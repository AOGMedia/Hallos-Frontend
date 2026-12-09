import type { Page, Route } from "@playwright/test";

/**
 * An in-memory stand-in for the Hallos backend, enough for the quiz class
 * builder. Tests read and change `api.state` directly.
 */

export const API = "https://api.example.invalid";
export const POINT_VALUE = { NGN: 1400, USD: 1 };

type Json = Record<string, unknown>;
export type FakeQuestion = {
  source: "host" | "pool";
  poolQuestionId: string | null;
  text: string;
  options: string[];
  correctIndex: number;
  difficulty: "easy" | "medium" | "hard";
  categoryId: string | null;
  subjectId: string | null;
  topicId: string | null;
  seconds: number;
};
export type FakeClass = Json & {
  id: string;
  status: string;
  version: number;
  title: string;
  currency: "NGN" | "USD";
  kind: string;
  startsAt: string | null;
  questions: FakeQuestion[];
  teams: Array<{ name: string; badge: string; colour: string; cap: number | null }>;
  rewards: { positions: number[]; perCorrect: number; teamPool: number };
};

export const LIMITS = {
  questionsMin: 3,
  questionsMax: 20,
  secondsDefault: 20,
  secondsMin: 5,
  secondsMax: 120,
  answerSeconds: 10,
  prizePositionsMax: 5,
  teamsMax: 4,
  contestantsMax: 500,
  liveMaxMinutes: 180,
  pointsMax: 100,
  points: { easy: 10, medium: 20, hard: 30 },
  priceMin: 0.1,
  priceMax: 100,
  rewardTotalMax: 1000,
  noticeHours: 24,
  fundDeadlineHours: 24,
};

const POOL = Array.from({ length: 6 }, (_, i) => ({
  id: `00000000-0000-4000-8000-00000000000${i + 1}`,
  text: `Pool question number ${i + 1}?`,
  options: ["Alpha", "Beta", "Gamma", "Delta"],
  correctIndex: i % 4,
  difficulty: (["easy", "medium", "hard"] as const)[i % 3],
  category: { id: "cat-1", name: "Science" },
  subject: null,
  topic: null,
}));

const rewardPoints = (c: FakeClass) =>
  c.rewards.positions.reduce((s, p) => s + p, 0) + c.rewards.perCorrect * c.questions.length + (c.kind === "competition" ? c.rewards.teamPool : 0);

export class FakeApi {
  state = {
    canHost: true,
    balance: { NGN: 0, USD: 0 } as Record<"NGN" | "USD", number>,
    classes: new Map<string, FakeClass>(),
    /** Every request body the builder sent, newest last. */
    saves: [] as Json[],
    nextId: 1,
  };

  addClass(patch: Partial<FakeClass> = {}): FakeClass {
    const id = `11111111-1111-4111-8111-${String(this.state.nextId++).padStart(12, "0")}`;
    const quiz: FakeClass = {
      id,
      status: "draft",
      version: 1,
      title: "",
      description: "",
      coverUrl: null,
      kind: "standard",
      currency: "NGN",
      sponsor: null,
      startsAt: null,
      durationMinutes: 60,
      maxContestants: 100,
      pricePoints: 0,
      points: { easy: 10, medium: 20, hard: 30 },
      answerSeconds: 10,
      turnMode: false,
      teams: [],
      questions: [],
      rewards: { positions: [], perCorrect: 0, teamPool: 0 },
      review: { reason: null, notes: [], reviewedAt: null },
      submittedAt: null,
      cancelledAt: null,
      cancelReason: null,
      ...patch,
    } as FakeClass;
    this.state.classes.set(id, quiz);
    return quiz;
  }

  /** A complete quiz, ready to submit. */
  readyClass(patch: Partial<FakeClass> = {}): FakeClass {
    return this.addClass({
      title: "Friday Science Night",
      startsAt: new Date(Date.now() + 4 * 86400_000).toISOString(),
      questions: POOL.slice(0, 3).map((p) => ({
        source: "host",
        poolQuestionId: null,
        text: p.text,
        options: p.options,
        correctIndex: p.correctIndex,
        difficulty: p.difficulty,
        categoryId: null,
        subjectId: null,
        topicId: null,
        seconds: 20,
      })),
      rewards: { positions: [10, 5], perCorrect: 0, teamPool: 0 },
      ...patch,
    });
  }

  private view(c: FakeClass) {
    const points = rewardPoints(c);
    const amount = Math.round(points * POINT_VALUE[c.currency] * 100) / 100;
    return {
      ...c,
      rewardPoints: points,
      rewardCost: { amount, currency: c.currency },
      hold: c.status === "open" ? { amount, currency: c.currency, points, heldAt: new Date().toISOString() } : null,
      walletBalance: { amount: this.state.balance[c.currency], currency: c.currency },
      fundDeadline: c.status === "awaiting_funds" && c.startsAt ? new Date(new Date(c.startsAt).getTime() - 86400_000).toISOString() : null,
    };
  }

  async install(page: Page) {
    await page.addInitScript(() => {
      window.localStorage.setItem("auth_token", "e2e.fake.token");
      // The dashboard's promo modal and banner, already dismissed.
      window.localStorage.setItem("hallos-promo", JSON.stringify({ state: { modalDismissed: true, bannerDismissed: true }, version: 0 }));
    });
    await page.route(`${API}/**`, (route) => this.handle(route));
  }

  private async handle(route: Route) {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const body = (() => {
      try {
        return (request.postDataJSON() ?? {}) as Json;
      } catch {
        return {};
      }
    })();
    const cors = {
      "access-control-allow-origin": request.headers()["origin"] ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    };
    const reply = (status: number, payload: unknown) =>
      route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(payload) });
    const ok = (data: unknown) => reply(200, { success: true, data });
    const fail = (status: number, message: string, extra: Json = {}) => reply(status, { success: false, message, ...extra });

    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });

    if (path === "/auth/me" || path === "/api/auth/me") {
      return ok({ id: "host-1", email: "host@example.com", firstname: "Ada", lastname: "Host", role: "user" });
    }

    const base = "/api/live-quiz";
    if (!path.startsWith(base)) return fail(404, "Not here.");
    const rest = path.slice(base.length);

    if (rest === "/config") {
      return ok({ enabled: this.state.canHost, canHost: this.state.canHost, pointsName: "Hallos Points", pointsShort: "HP", pointValue: POINT_VALUE, limits: LIMITS });
    }
    if (!this.state.canHost) return fail(403, "Quiz classes aren’t open yet. Check back soon.");

    if (rest === "/classes/mine") {
      const items = [...this.state.classes.values()].map((c) => ({
        id: c.id,
        status: c.status,
        title: c.title,
        coverUrl: c.coverUrl ?? null,
        kind: c.kind,
        currency: c.currency,
        startsAt: c.startsAt,
        pricePoints: c.pricePoints,
        questionCount: c.questions.length,
        rewardPoints: rewardPoints(c),
        updatedAt: new Date().toISOString(),
      }));
      return ok({ items });
    }
    if (rest === "/classes" && method === "POST") {
      this.state.saves.push(body);
      const created = this.addClass(body as Partial<FakeClass>);
      return ok(this.view(created));
    }
    if (rest === "/pool/taxonomy") return ok([{ id: "cat-1", name: "Science", questionCount: POOL.length, subjects: [] }]);
    if (rest === "/pool") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const items = POOL.filter((p) => !q || p.text.toLowerCase().includes(q)).map(({ correctIndex, ...p }) => {
        void correctIndex;
        return p;
      });
      return ok({ items, pagination: { page: 1, totalPages: 1, total: items.length } });
    }
    if (rest === "/pool/pick" && method === "POST") {
      const ids = (body.ids as string[]) ?? [];
      return ok({
        questions: POOL.filter((p) => ids.includes(p.id)).map((p) => ({
          source: "pool",
          poolQuestionId: p.id,
          text: p.text,
          options: p.options,
          correctIndex: p.correctIndex,
          difficulty: p.difficulty,
          categoryId: p.category.id,
          subjectId: null,
          topicId: null,
          seconds: 20,
        })),
      });
    }
    if (rest === "/questions/check" && method === "POST") {
      const rows = (body.rows as Array<{ line: number; question: string; options: string[]; correct: string; difficulty: string }>) ?? [];
      const questions: FakeQuestion[] = [];
      const errors: Array<{ line: number; field: string; message: string }> = [];
      for (const row of rows) {
        const options = row.options.filter(Boolean);
        const correctIndex = "ABCDE".indexOf(row.correct.toUpperCase());
        if (row.question.length < 5) errors.push({ line: row.line, field: "question", message: "Write the question." });
        else if (correctIndex < 0 || correctIndex >= options.length) errors.push({ line: row.line, field: "correct", message: "Use a letter of a filled option." });
        else
          questions.push({
            source: "host",
            poolQuestionId: null,
            text: row.question,
            options,
            correctIndex,
            difficulty: (row.difficulty.toLowerCase() as FakeQuestion["difficulty"]) || "easy",
            categoryId: null,
            subjectId: null,
            topicId: null,
            seconds: 20,
          });
      }
      return ok({ questions, errors });
    }
    if (rest === "/uploads/image" && method === "POST") return ok({ url: "/upload/cover-e2e.png" });

    const match = /^\/classes\/([^/]+)(?:\/(submit|withdraw|fund|cancel))?$/.exec(rest);
    if (!match) return fail(404, "Not found.");
    const quiz = this.state.classes.get(match[1]);
    if (!quiz) return fail(404, "This quiz class doesn’t exist.");
    const action = match[2];

    if (!action && method === "GET") return ok(this.view(quiz));
    if (!action && method === "DELETE") {
      this.state.classes.delete(quiz.id);
      return ok({ id: quiz.id });
    }
    if (!action && method === "PUT") {
      this.state.saves.push(body);
      if (body.version !== quiz.version) return fail(409, "This quiz changed since you opened it. Reload to see the latest version.", { field: "version" });
      if (quiz.status === "in_review") return fail(409, "This quiz is being reviewed. Withdraw it from review to make changes.");
      const { version, ...draft } = body;
      void version;
      const contentChanged =
        ["awaiting_funds", "open"].includes(quiz.status) &&
        JSON.stringify({ ...draft, startsAt: 0, durationMinutes: 0, maxContestants: 0 }) !==
          JSON.stringify(
            Object.fromEntries(Object.keys(draft).map((k) => [k, ["startsAt", "durationMinutes", "maxContestants"].includes(k) ? 0 : quiz[k]])),
          );
      Object.assign(quiz, draft, { version: quiz.version + 1 });
      if (contentChanged) {
        quiz.status = "in_review";
        return ok({ ...this.view(quiz), notice: "Your changes went back to review. The held rewards are back in your wallet until it is approved." });
      }
      return ok(this.view(quiz));
    }
    if (action === "submit") {
      if (body.version !== quiz.version) return fail(409, "This quiz changed since you opened it.", { field: "version" });
      Object.assign(quiz, { status: "in_review", version: quiz.version + 1, submittedAt: new Date().toISOString() });
      return ok(this.view(quiz));
    }
    if (action === "withdraw") {
      Object.assign(quiz, { status: "draft", version: quiz.version + 1 });
      return ok(this.view(quiz));
    }
    if (action === "fund") {
      const cost = this.view(quiz).rewardCost.amount;
      const balance = this.state.balance[quiz.currency];
      if (balance < cost) {
        return fail(402, "Your wallet doesn’t have enough for the rewards yet. Top up and try again.", {
          details: { currency: quiz.currency, amount: cost, balance, shortfall: Math.round((cost - balance) * 100) / 100 },
        });
      }
      this.state.balance[quiz.currency] = balance - cost;
      Object.assign(quiz, { status: "open", version: quiz.version + 1 });
      return ok(this.view(quiz));
    }
    if (action === "cancel") {
      Object.assign(quiz, { status: "cancelled", version: quiz.version + 1, cancelReason: (body.reason as string) || null });
      return ok(this.view(quiz));
    }
    return fail(404, "Not found.");
  }
}
