/**
 * A small stand-in for the quiz room's server (/api/live-quiz/room/:id/...).
 * No video (video: null), so the room polls its state, which is all the
 * tests need. Tests drive the "other side" (a host picking you, the quiz
 * ending) by changing `room.state` directly.
 */

type Json = Record<string, unknown>;
type Role = "host" | "cohost" | "contestant" | "viewer";

export interface FakeRoomQuestion {
  text: string;
  options: string[];
  correctIndex: number;
  difficulty: "easy" | "medium" | "hard";
  seconds: number;
}

export const ME = { userId: 7, name: "Ada Player" };
export const TEAMS = [
  { id: "team-owls", name: "UNILAG Owls", badge: "UO", colour: "#6a57e5" },
  { id: "team-eagles", name: "Covenant Eagles", badge: "CE", colour: "#14c877" },
];
export const HOST = { id: 9, name: "Bola Ade", avatarUrl: null };

export class FakeRoom {
  questions: FakeRoomQuestion[];
  state: Json & {
    status: string;
    seq: number;
    round: (Json & { id: string; status: string; answererId: number | null; winnerId: number | null; correctIndex?: number }) | null;
    hands: { queue: Array<{ userId: number; name: string; teamId: string | null; raisedAt: string }>; total: number };
    me: { userId: number; role: Role; hand: string | null; attempted: boolean; teamId: string | null };
    progress: { played: number; total: number; pushed: number };
    leaderboard: { people: Json[]; teams: Json[]; me: Json | null };
  };
  /** Every action request, newest last: { action, body }. */
  calls: Array<{ action: string; body: Json }> = [];
  /** What GET results says was paid (tests set it; null leaves it out, like an older server). */
  prizes: Json | null = null;
  /** Recording files (tests add them): ready ones wait for Save or Discard. */
  recordings: Array<{ id: string | null; filename: string; status: string; isPublic: boolean; url: string | null; previewUrl?: string | null; startedAt: string | null; endedAt: string | null; seconds: number | null }> = [];
  /** GET recordings says a file is still being prepared. */
  processing = false;
  private pushed = 0;

  constructor(
    id: string,
    { role = "contestant", status = "live", questions, competition = false }: { role?: Role; status?: string; questions?: FakeRoomQuestion[]; competition?: boolean } = {},
  ) {
    this.questions = questions ?? [
      { text: "What is the closest planet to the sun?", options: ["Venus", "Mercury", "Mars", "Earth"], correctIndex: 1, difficulty: "easy", seconds: 60 },
      { text: "How many legs does a spider have?", options: ["Six", "Ten", "Eight", "Twelve"], correctIndex: 2, difficulty: "medium", seconds: 60 },
    ];
    this.state = {
      id,
      status,
      title: "Friday Science Night",
      coverUrl: null,
      kind: competition ? "competition" : "standard",
      startsAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      liveAt: status === "live" ? new Date().toISOString() : null,
      endedAt: null,
      endReason: null,
      sponsor: null,
      host: HOST,
      cohosts: [],
      answerSeconds: 10,
      turnMode: competition,
      paused: null,
      progress: { played: 0, total: this.questions.length, pushed: 0 },
      round: null,
      hands: { queue: [], total: 0 },
      contestants: 4,
      teams: competition ? TEAMS : [],
      leaderboard: { people: [], teams: [], me: null },
      chat: { slowModeSeconds: 0, muted: false },
      recording: { mode: "off", on: false, since: null },
      ...(role === "host" || role === "cohost" ? { playersJoined: 3 } : {}),
      pointsName: "Morgan Points",
      pointsShort: "MP",
      me: { userId: role === "host" ? HOST.id : ME.userId, role, hand: null, attempted: false, teamId: competition && role !== "host" ? TEAMS[0].id : null },
      seq: 1,
      serverTime: new Date().toISOString(),
    };
    if (role === "host" || role === "cohost") this.refreshSheet();
  }

  /** Opens the next question, as if the host pushed it. */
  push() {
    const q = this.questions[this.pushed];
    if (!q) return;
    this.pushed += 1;
    const now = Date.now();
    this.state.round = {
      id: `round-${this.pushed}`,
      number: this.pushed,
      status: "open",
      text: q.text,
      options: q.options,
      difficulty: q.difficulty,
      points: 10,
      seconds: q.seconds,
      openedAt: new Date(now).toISOString(),
      deadlineAt: new Date(now + q.seconds * 1000).toISOString(),
      remainingMs: null,
      answererId: null,
      answerDeadlineAt: null,
      winnerId: null,
      // Competitions take turns: team 1 on odd questions, team 2 on even ones.
      turnTeamId: this.state.turnMode ? TEAMS[(this.pushed - 1) % TEAMS.length].id : null,
      openToAll: false,
      answerer: null,
      winner: null,
    };
    this.state.progress = { ...this.state.progress, pushed: this.pushed };
    this.state.hands = { queue: [], total: 0 };
    this.state.me = { ...this.state.me, hand: null, attempted: false };
    this.bump();
  }

  /** The host picks someone (ME by default). */
  pick(userId = ME.userId, name = ME.name) {
    const round = this.state.round;
    if (!round) return;
    const left = Math.max(0, Date.parse(String(round.deadlineAt)) - Date.now());
    Object.assign(round, {
      status: "answering",
      answererId: userId,
      answerer: { userId, name, teamId: null },
      remainingMs: left,
      answerDeadlineAt: new Date(Date.now() + 10_000).toISOString(),
    });
    this.state.hands = { queue: this.state.hands.queue.filter((h) => h.userId !== userId), total: Math.max(0, this.state.hands.total - 1) };
    if (userId === this.state.me.userId) this.state.me = { ...this.state.me, hand: "picked" };
    this.bump();
  }

  end() {
    this.state.status = "ended";
    this.state.endedAt = new Date().toISOString();
    this.state.endReason = "host";
    this.bump();
  }

  private bump() {
    this.state.seq += 1;
    this.state.serverTime = new Date().toISOString();
    if (this.state.me.role === "host" || this.state.me.role === "cohost") this.refreshSheet();
  }

  private refreshSheet() {
    const toRun = (q: FakeRoomQuestion | undefined, position: number) =>
      q ? { id: `q-${position}`, position, text: q.text, options: q.options, correctIndex: q.correctIndex, difficulty: q.difficulty, seconds: q.seconds } : null;
    const active = this.state.round && ["open", "answering"].includes(this.state.round.status);
    this.state.runSheet = {
      current: active ? toRun(this.questions[this.pushed - 1], this.pushed) : null,
      next: toRun(this.questions[this.pushed], this.pushed + 1),
      played: this.state.progress.played,
      total: this.questions.length,
    };
  }

  private results() {
    const people = this.state.leaderboard.people;
    return {
      id: this.state.id,
      title: this.state.title,
      status: this.state.status,
      endedAt: this.state.endedAt,
      endReason: this.state.endReason,
      played: this.state.progress.played,
      total: this.questions.length,
      podium: people.slice(0, 3),
      people,
      teams: this.state.leaderboard.teams,
      me: this.state.leaderboard.me,
      pointsName: "Morgan Points",
      pointsShort: "MP",
      ...(this.prizes ? { prizes: this.prizes } : {}),
    };
  }

  private join() {
    return { role: this.state.me.role, seat: "seat-1", seatId: "seat-id-1", video: null, state: this.state, warning: null };
  }

  /** Answers one room request, or null if it isn't a room request. */
  handle(action: string, method: string, body: Json): { status: number; data?: unknown; message?: string } | null {
    if (method !== "GET") this.calls.push({ action, body });
    const s = this.state;
    const round = s.round;
    switch (`${method} ${action}`) {
      case "POST join":
        return { status: 200, data: this.join() };
      case "GET state":
        s.serverTime = new Date().toISOString();
        return { status: 200, data: s };
      case "POST heartbeat":
        return { status: 200, data: { status: s.status, serverTime: new Date().toISOString() } };
      case "GET leaderboard":
        return { status: 200, data: s.leaderboard };
      case "GET results":
        return s.status === "ended" ? { status: 200, data: this.results() } : { status: 409, message: "The quiz hasn't ended yet." };
      case "POST go-live":
        s.status = "live";
        s.liveAt = new Date().toISOString();
        this.bump();
        return { status: 200, data: this.join() };
      case "POST push":
        if (round && ["open", "answering"].includes(round.status)) return { status: 409, message: "Finish this question first." };
        this.push();
        return { status: 200, data: { round: s.round!.id } };
      case "POST skip":
        if (!round) return { status: 409, message: "No question on air." };
        round.status = "skipped";
        round.correctIndex = this.questions[this.pushed - 1].correctIndex;
        s.progress = { ...s.progress, played: s.progress.played + 1 };
        this.bump();
        return { status: 200, data: { round: round.id } };
      case "POST end":
        this.end();
        return { status: 200, data: { status: "ended" } };
      case "POST hand": {
        if (!round || round.status !== "open") return { status: 409, message: "Hands are down for now." };
        const up = Boolean(body.up);
        const queue = s.hands.queue.filter((h) => h.userId !== s.me.userId);
        if (up) queue.push({ userId: s.me.userId, name: ME.name, teamId: s.me.teamId, raisedAt: new Date().toISOString() });
        s.hands = { queue, total: queue.length };
        s.me = { ...s.me, hand: up ? "up" : "down" };
        this.bump();
        return { status: 200, data: { round: round.id, hand: s.me.hand } };
      }
      case "POST answer": {
        if (!round || round.status !== "answering" || round.answererId !== s.me.userId) return { status: 409, message: "It isn't your turn." };
        const q = this.questions[this.pushed - 1];
        const correct = body.option === q.correctIndex;
        s.me = { ...s.me, attempted: true, hand: "done" };
        if (correct) {
          Object.assign(round, { status: "won", winnerId: s.me.userId, winner: { userId: s.me.userId, name: ME.name, teamId: s.me.teamId }, correctIndex: q.correctIndex });
          const row = { rank: 1, userId: s.me.userId, name: ME.name, teamId: null, points: 10, correct: 1, answered: 1 };
          s.leaderboard = { people: [row], teams: [], me: row };
          s.progress = { ...s.progress, played: s.progress.played + 1 };
        } else {
          Object.assign(round, { status: "open", answererId: null, answerer: null, answerDeadlineAt: null });
        }
        this.bump();
        return { status: 200, data: { correct, points: correct ? 10 : 0, correctIndex: correct ? q.correctIndex : undefined } };
      }
      case "POST recording": {
        const rec = s.recording as { mode: string; on: boolean; since: string | null };
        if (body.action === "mode") {
          rec.mode = String(body.mode);
          if (s.status === "live" && rec.mode === "full" && !rec.on) Object.assign(rec, { on: true, since: new Date().toISOString() });
          if (rec.mode === "off") Object.assign(rec, { on: false, since: null });
        } else if (body.action === "start") {
          if (s.status !== "live") return { status: 409, message: "Recording starts once the quiz is live." };
          if (rec.mode === "off") rec.mode = "manual";
          Object.assign(rec, { on: true, since: rec.since ?? new Date().toISOString() });
        } else if (body.action === "stop") {
          if (rec.mode === "full") rec.mode = "manual";
          Object.assign(rec, { on: false, since: null });
        }
        this.bump();
        return { status: 200, data: rec };
      }
      case "GET recordings":
        return { status: 200, data: this.recordingList() };
      case "POST recordings": {
        const file = this.recordings.find((r) => r.filename === body.filename);
        if (!file) return { status: 404, message: "That recording isn’t there any more." };
        if (body.action === "discard") this.recordings = this.recordings.filter((r) => r !== file);
        else Object.assign(file, { id: file.id ?? `rec-${file.filename}`, status: "saved", url: file.previewUrl ?? "/upload/recording.mp4", previewUrl: null });
        return { status: 200, data: this.recordingList() };
      }
      case "GET gifts":
        return {
          status: 200,
          data: {
            gifts: [{ code: "rose", name: "Rose", emoji: "🌹", animation: "bloom", points: 0.3, prices: { NGN: 420, USD: 0.3 } }],
            currency: "NGN",
            balances: { NGN: 1000, USD: 0 },
            pointsName: "Morgan Points",
            pointsShort: "MP",
            canGift: s.status === "live",
          },
        };
      default: {
        const share = /^recordings\/([^/]+)\/public$/.exec(action);
        if (share && method === "POST") {
          const file = this.recordings.find((r) => r.id === share[1] && r.status === "saved");
          if (!file) return { status: 404, message: "Only a saved recording can be shared." };
          file.isPublic = body.public === true;
          return { status: 200, data: file };
        }
        return null;
      }
    }
  }

  private recordingList() {
    return { recording: this.state.recording, recordings: this.recordings, processing: this.processing, unavailable: false, canSave: true };
  }
}
