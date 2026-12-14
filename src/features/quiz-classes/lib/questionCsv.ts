import type { ImportRow } from "../api";

// Same reader as the admin app's pool import (hallos-admin/src/features/live-quiz/lib/question-csv.ts).

/**
 * Reading a question spreadsheet saved as CSV (Excel and Google Sheets both
 * export it). Pure functions: no React, no network.
 *
 * Columns, in any order, matched ignoring case and spacing:
 *   Question, Option A … Option E, Correct (A–E), Difficulty, Category, Subject, Topic
 */

export const MAX_IMPORT_ROWS = 500;

const LETTERS = ["A", "B", "C", "D", "E"] as const;

const COLUMNS = {
  question: ["question", "questiontext"],
  correct: ["correct", "correctanswer", "answer"],
  difficulty: ["difficulty", "level"],
  category: ["category"],
  subject: ["subject"],
  topic: ["topic"],
} as const;

/** The header row of the template, also used to name columns in error messages. */
export const TEMPLATE_HEADERS = [
  "Question",
  "Option A",
  "Option B",
  "Option C",
  "Option D",
  "Option E",
  "Correct",
  "Difficulty",
  "Category",
  "Subject",
  "Topic",
];

const TEMPLATE_EXAMPLES = [
  ["What is the capital of Nigeria?", "Lagos", "Abuja", "Kano", "Ibadan", "", "B", "easy", "General knowledge", "Geography", "Capitals"],
  ["Which gas do plants take in?", "Oxygen", "Carbon dioxide", "", "", "", "B", "medium", "Science", "Biology", ""],
];

const quote = (cell: string) => (/[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);

/** A ready-to-fill template with two example rows. */
export function templateCsv(): string {
  return [TEMPLATE_HEADERS, ...TEMPLATE_EXAMPLES].map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
}

interface CsvRecord {
  /** The line in the file where this record starts (1 = header). */
  line: number;
  cells: string[];
}

/** RFC 4180 CSV: quoted cells may hold commas, quotes ("") and line breaks. */
export function parseCsv(text: string): CsvRecord[] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let startLine = 1;

  const endCell = () => {
    cells.push(cell);
    cell = "";
  };
  const endRecord = () => {
    endCell();
    if (cells.some((c) => c.trim() !== "")) records.push({ line: startLine, cells });
    cells = [];
  };

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        if (ch === "\n") line += 1;
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") endCell();
    else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && source[i + 1] === "\n") i += 1;
      endRecord();
      line += 1;
      startLine = line;
    } else cell += ch;
  }
  if (cell !== "" || cells.length) endRecord();
  return records;
}

const normalise = (header: string) => header.toLowerCase().replace(/[^a-z]/g, "");

export type ReadResult = { rows: ImportRow[] } | { problem: string };

/** CSV text → rows for the server, or a plain-words reason the file can't be used. */
export function readQuestionCsv(text: string): ReadResult {
  const records = parseCsv(text);
  if (records.length === 0) return { problem: "The file is empty." };

  const [header, ...body] = records;
  const headers = header.cells.map(normalise);
  const find = (names: readonly string[]) => headers.findIndex((h) => names.includes(h));
  const at = {
    question: find(COLUMNS.question),
    correct: find(COLUMNS.correct),
    difficulty: find(COLUMNS.difficulty),
    category: find(COLUMNS.category),
    subject: find(COLUMNS.subject),
    topic: find(COLUMNS.topic),
    options: LETTERS.map((letter) => find([`option${letter.toLowerCase()}`, letter.toLowerCase()])),
  };

  const missing = [
    at.question < 0 && "Question",
    at.options[0] < 0 && "Option A",
    at.options[1] < 0 && "Option B",
    at.correct < 0 && "Correct",
    at.difficulty < 0 && "Difficulty",
  ].filter(Boolean);
  if (missing.length) {
    return { problem: `The first row needs these column names: ${missing.join(", ")}. Download the template to see the layout.` };
  }
  if (body.length === 0) return { problem: "The file has column names but no questions." };
  if (body.length > MAX_IMPORT_ROWS) {
    return { problem: `The file has ${body.length.toLocaleString("en-NG")} questions. Import at most ${MAX_IMPORT_ROWS.toLocaleString("en-NG")} at a time.` };
  }

  const cell = (record: CsvRecord, index: number) => (index >= 0 ? (record.cells[index] ?? "").trim() : "");
  return {
    rows: body.map((record) => ({
      line: record.line,
      question: cell(record, at.question),
      options: at.options.map((index) => cell(record, index)),
      correct: cell(record, at.correct),
      difficulty: cell(record, at.difficulty),
      category: cell(record, at.category),
      subject: cell(record, at.subject),
      topic: cell(record, at.topic),
    })),
  };
}

/** A server field name ("options.2", "correct") → the column people see ("Option C", "Correct"). */
export function columnName(field: string): string {
  const option = /^options\.(\d)$/.exec(field);
  if (option) return `Option ${LETTERS[Number(option[1])] ?? "?"}`;
  const names: { [field: string]: string } = {
    question: "Question",
    options: "Options",
    correct: "Correct",
    difficulty: "Difficulty",
    category: "Category",
    subject: "Subject",
    topic: "Topic",
  };
  return names[field] ?? field;
}
