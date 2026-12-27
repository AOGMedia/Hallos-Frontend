import type { Page, Route } from "@playwright/test";
import { FakeRoom } from "./fake-room";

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
  /** Repeating shows: episodes share a showId (a lone quiz is its own show). */
  showId?: string;
  number?: number;
};

/** A show's season leaderboard as the backend sends it. */
export type FakeSeason = {
  episodesPlayed: number;
  people: Array<{ rank: number; userId: number; name: string; avatarUrl: string | null; points: number; correct: number; episodes: number }>;
  me: FakeSeason["people"][number] | null;
};

const APPROVED_OR_LATER = ["awaiting_funds", "open", "live", "ended"];

/** Same steps as the backend's rules/series.js. */
function stepDate(from: string, every: string, steps: number) {
  const d = new Date(from);
  if (every === "day") d.setUTCDate(d.getUTCDate() + steps);
  else if (every === "week") d.setUTCDate(d.getUTCDate() + 7 * steps);
  else if (every === "fortnight") d.setUTCDate(d.getUTCDate() + 14 * steps);
  else {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + steps);
    d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  return d.toISOString();
}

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

/** A quiz class as contestants see it (the public page). */
export type FakePublic = Json & {
  id: string;
  status: string;
  title: string;
  kind: "standard" | "competition";
  currency: "NGN" | "USD";
  startsAt: string;
  pricePoints: number;
  registered: number;
  maxContestants: number;
  teams: Array<{ id: string; name: string; badge: string; colour: string; cap: number | null; members: number; token: string }>;
  isHost: boolean;
};
export type FakeRegistration = {
  id: string;
  status: "pending" | "confirmed" | "cancelled";
  method: "free" | "wallet" | "card";
  team: { id: string; name: string; colour: string } | null;
  payment: { status: string; amount: number; currency: "NGN" | "USD"; refundReason: string | null } | null;
  registeredAt: string | null;
  cancelledAt: string | null;
  isTest: boolean;
};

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
    /** False: /auth/me answers 401 (pair with removing the saved token). */
    signedIn: true,
    publics: new Map<string, FakePublic>(),
    registrations: new Map<string, FakeRegistration>(),
    /** Card checkouts opened: reference -> quiz id. */
    checkouts: new Map<string, { quizId: string; amount: number; currency: "NGN" | "USD"; teamId: string | null }>(),
    /** Checkouts the buyer finished paying. */
    paid: new Set<string>(),
    /** Every registration request body, newest last. */
    registers: [] as Json[],
    /** Contestants for the host's list, by quiz id. */
    contestants: new Map<string, Array<{ id: string; userId: number; name: string; method: string; team: { name: string; colour: string } | null; registeredAt: string }>>(),
    /** Quiz rooms, by quiz id (see fake-room.ts). */
    rooms: new Map<string, FakeRoom>(),
    /** Season leaderboards, by show id. Episodes are the publics whose series.showId matches. */
    seasons: new Map<string, FakeSeason>(),
    /** Every join-all request body, newest last. */
    joinAlls: [] as Json[],
    /** Which gateway takes card payments (Whop opens its embedded checkout on our own page). */
    cardGateway: "paystack" as "paystack" | "whop",
    /** Answers for /api/payments/verify/:reference, in order (the last one repeats). */
    verifyReplies: new Map<string, Array<{ status: number; body: Json }>>(),
    /** Every verify request: reference and its query string. */
    verifyCalls: [] as Array<{ reference: string; query: Record<string, string> }>,
  };

  /** A repeating show on the public side: `count` open episodes a week apart. Returns the show id and episodes. */
  addShow(count: number, patch: Partial<FakePublic> = {}, season?: FakeSeason) {
    const showId = `33333333-3333-4333-8333-${String(this.state.nextId++).padStart(12, "0")}`;
    const first = Date.now() + 2 * 86400_000;
    const episodes = Array.from({ length: count }, (_, i) =>
      this.addPublic({
        title: "Friday Science Night",
        startsAt: new Date(first + i * 7 * 86400_000).toISOString(),
        series: { showId, episode: i + 1 },
        ...patch,
      }),
    );
    this.state.seasons.set(showId, season ?? { episodesPlayed: 0, people: [], me: null });
    return { showId, episodes };
  }

  /** A quiz room for a quiz id. */
  addRoom(id: string, options: ConstructorParameters<typeof FakeRoom>[1] = {}): FakeRoom {
    const room = new FakeRoom(id, options);
    this.state.rooms.set(id, room);
    return room;
  }

  /** A quiz class on the public list. Defaults: open, free, starts in 3 days, 100 places. */
  addPublic(patch: Partial<FakePublic> = {}): FakePublic {
    const id = `22222222-2222-4222-8222-${String(this.state.nextId++).padStart(12, "0")}`;
    const quiz: FakePublic = {
      id,
      status: "open",
      title: "Friday Science Night",
      description: "Fast questions about the world around us.",
      coverUrl: null,
      kind: "standard",
      currency: "NGN",
      startsAt: new Date(Date.now() + 3 * 86400_000).toISOString(),
      durationMinutes: 45,
      pricePoints: 0,
      rewardPoints: 15,
      questionCount: 10,
      registered: 4,
      maxContestants: 100,
      host: { id: 9, name: "Bola Ade", avatarUrl: null },
      sponsor: null,
      points: { easy: 10, medium: 20, hard: 30 },
      turnMode: false,
      rewards: { positions: [10, 5], perCorrect: 0, teamPool: 0 },
      teams: [],
      isHost: false,
      pointsName: "Morgan Points",
      pointsShort: "MP",
      ...patch,
    };
    this.state.publics.set(id, quiz);
    return quiz;
  }

  private fees(q: FakePublic) {
    if (!(q.pricePoints > 0)) return null;
    const amount = (c: "NGN" | "USD") => Math.round(q.pricePoints * POINT_VALUE[c] * 100) / 100;
    return { NGN: { amount: amount("NGN"), card: true }, USD: { amount: amount("USD"), card: amount("USD") >= 0.5 } };
  }

  private publicView(q: FakePublic, team: string | null) {
    const { teams, ...rest } = q;
    const joining = team ? teams.find((t) => t.token === team) : null;
    return {
      ...rest,
      teams: teams.map(({ token, ...t }) => {
        void token;
        return t;
      }),
      joiningTeam: joining ? { id: joining.id, name: joining.name, colour: joining.colour } : null,
      registration: this.state.signedIn ? (this.state.registrations.get(q.id) ?? null) : null,
      fees: this.fees(q),
    };
  }

  private confirm(q: FakePublic, method: FakeRegistration["method"], teamId: string | null, payment: FakeRegistration["payment"]) {
    const team = q.teams.find((t) => t.id === teamId) ?? null;
    if (team) team.members += 1;
    q.registered += 1;
    const registration: FakeRegistration = {
      id: `reg-${q.id}`,
      status: "confirmed",
      method,
      team: team ? { id: team.id, name: team.name, colour: team.colour } : null,
      payment,
      registeredAt: new Date().toISOString(),
      cancelledAt: null,
      isTest: false,
    };
    this.state.registrations.set(q.id, registration);
    return registration;
  }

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

  /** The episodes of a host quiz's show, oldest first. */
  private episodesOf(c: FakeClass) {
    const showId = c.showId ?? c.id;
    return [...this.state.classes.values()].filter((e) => (e.showId ?? e.id) === showId).sort((a, b) => (a.number ?? 1) - (b.number ?? 1));
  }

  private seriesOf(c: FakeClass) {
    const episodes = this.episodesOf(c);
    return {
      showId: c.showId ?? c.id,
      number: c.number ?? 1,
      isSeries: episodes.length > 1,
      sharedLocked: episodes.some((e) => e.id !== c.id && APPROVED_OR_LATER.includes(e.status)),
      episodesMax: 12,
      episodes: episodes.map((e) => ({ id: e.id, number: e.number ?? 1, status: e.status, startsAt: e.startsAt, questionCount: e.questions.length })),
    };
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
      ...(c.status === "open"
        ? {
            registrations: { confirmed: (this.state.contestants.get(c.id) ?? []).length },
            shareUrl: `https://hallos.net/quiz-classes/${c.id}`,
            teamLinks: (c.teams as Array<{ id?: string; name: string }>).map((t, i) => ({
              teamId: t.id ?? `team-${i}`,
              name: t.name,
              url: `https://hallos.net/quiz-classes/${c.id}?team=tok${i}`,
            })),
          }
        : {}),
      series: this.seriesOf(c),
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
      if (!this.state.signedIn) return fail(401, "Not signed in.");
      return ok({ id: "host-1", email: "host@example.com", firstname: "Ada", lastname: "Host", role: "user" });
    }

    // ----- Payments: the return page asks whether a checkout was paid -----
    const verifyMatch = /^\/api\/payments\/verify\/([^/]+)$/.exec(path);
    if (verifyMatch) {
      const reference = decodeURIComponent(verifyMatch[1]);
      this.state.verifyCalls.push({ reference, query: Object.fromEntries(url.searchParams) });
      const queue = this.state.verifyReplies.get(reference);
      if (!queue?.length) return fail(404, "Payment not found.");
      const next = queue.length > 1 ? queue.shift()! : queue[0];
      return reply(next.status, next.body);
    }

    const base = "/api/live-quiz";
    if (!path.startsWith(base)) return fail(404, "Not here.");
    const rest = path.slice(base.length);

    // ----- The quiz room -----
    const inRoom = /^\/room\/([^/]+)\/([a-z-]+(?:\/[^/]+\/public)?)$/.exec(rest);
    if (inRoom) {
      const room = this.state.rooms.get(inRoom[1]);
      if (!room) return fail(404, "This quiz class doesn’t exist.");
      const answer = room.handle(inRoom[2], method, body);
      if (!answer) return fail(404, "Not here.");
      return answer.status === 200 ? ok(answer.data) : fail(answer.status, answer.message ?? "No.");
    }

    // ----- Contestants -----
    if (rest === "/public/classes") {
      const items = [...this.state.publics.values()].filter((q) => q.status === "open" || q.status === "live").map((q) => this.publicView(q, null));
      return ok({ items, pagination: { page: 1, totalPages: 1, total: items.length } });
    }
    const pub = /^\/public\/classes\/([^/]+)$/.exec(rest);
    if (pub) {
      const q = this.state.publics.get(pub[1]);
      return q ? ok(this.publicView(q, url.searchParams.get("team"))) : fail(404, "This quiz class doesn’t exist.");
    }
    const showMatch = /^\/(?:public\/shows|shows)\/([^/]+)(\/register-all)?$/.exec(rest);
    if (showMatch) {
      const showId = showMatch[1];
      const season = this.state.seasons.get(showId);
      const episodes = [...this.state.publics.values()]
        .filter((q) => (q.series as { showId: string } | undefined)?.showId === showId)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      if (!season || !episodes.length) return fail(404, "This show doesn’t exist.");
      const mine = (q: FakePublic) => this.state.signedIn && this.state.registrations.get(q.id)?.status === "confirmed";
      const toJoin = episodes.filter((q) => q.status === "open" && !mine(q) && q.registered < q.maxContestants);
      const sum = (c: "NGN" | "USD") => Math.round(toJoin.reduce((s, q) => s + (this.fees(q)?.[c].amount ?? 0), 0) * 100) / 100;
      const pricePoints = toJoin.reduce((s, q) => s + q.pricePoints, 0);

      if (showMatch[2] && method === "POST") {
        this.state.joinAlls.push(body);
        if (body.method === "card") return fail(400, "To join every episode at once, pay from your wallet. Or register for each episode on its own.", { field: "method" });
        if (!toJoin.length) return fail(409, "You’re already in every upcoming episode you can join.");
        const first = episodes[0];
        const teamId = first.kind === "competition" ? String(body.teamId ?? "") : null;
        if (teamId !== null && !first.teams.some((t) => t.id === teamId)) return fail(409, "Choose a team to join.");
        const currency = (body.currency as "NGN" | "USD") ?? first.currency;
        const total = sum(currency);
        if (pricePoints > 0 && this.state.balance[currency] < total) {
          const balance = this.state.balance[currency];
          return fail(402, "Your wallet doesn’t have enough for every episode. Top up, or register for each episode on its own.", {
            details: { currency, amount: total, balance, shortfall: Math.round((total - balance) * 100) / 100 },
          });
        }
        if (pricePoints > 0) this.state.balance[currency] -= total;
        const skipped = episodes
          .filter((q) => q.status === "open" && !toJoin.includes(q))
          .map((q) => ({ id: q.id, number: (q.series as { episode: number }).episode, startsAt: q.startsAt, reason: "You’re already registered for this quiz." }));
        for (const q of toJoin) {
          const fee = this.fees(q);
          this.confirm(q, fee ? "wallet" : "free", teamId, fee ? { status: "paid", amount: fee[currency].amount, currency, refundReason: null } : null);
        }
        return ok({
          registered: toJoin.map((q) => ({ id: q.id, number: (q.series as { episode: number }).episode, startsAt: q.startsAt })),
          skipped,
          charged: pricePoints > 0 ? { amount: total, currency } : null,
        });
      }

      const first = episodes[0];
      return ok({
        id: showId,
        title: first.title,
        description: first.description,
        coverUrl: first.coverUrl,
        kind: first.kind,
        currency: first.currency,
        host: first.host,
        sponsor: first.sponsor,
        teams: first.teams.map(({ id, name, badge, colour, cap }) => ({ id, name, badge, colour, cap })),
        episodes: episodes.map((q) => {
          const view = this.publicView(q, null);
          return { ...view, number: (q.series as { episode: number }).episode, registeredByMe: Boolean(mine(q)) };
        }),
        season,
        joinAll: { count: toJoin.length, pricePoints, fees: pricePoints > 0 ? { NGN: { amount: sum("NGN") }, USD: { amount: sum("USD") } } : null },
        pointsName: "Morgan Points",
        pointsShort: "MP",
        isHost: first.isHost,
      });
    }

    if (rest === "/registrations/mine") {
      const items = [...this.state.registrations.entries()].map(([quizId, r]) => {
        const q = this.state.publics.get(quizId)!;
        return {
          id: q.id,
          title: q.title,
          coverUrl: null,
          kind: q.kind,
          status: q.status,
          startsAt: q.startsAt,
          durationMinutes: 45,
          registration: { id: r.id, status: r.status, method: r.method, registeredAt: r.registeredAt },
          team: r.team ? { name: r.team.name, colour: r.team.colour } : null,
        };
      });
      return ok({ items });
    }
    if (rest === "/registrations/verify" && method === "POST") {
      const checkout = this.state.checkouts.get(String(body.reference));
      if (!checkout) return fail(404, "We couldn’t find that payment.");
      const q = this.state.publics.get(checkout.quizId)!;
      if (this.state.paid.has(String(body.reference)) && this.state.registrations.get(q.id)?.status !== "confirmed") {
        this.confirm(q, "card", checkout.teamId, { status: "paid", amount: checkout.amount, currency: checkout.currency, refundReason: null });
      }
      return ok(this.state.registrations.get(q.id) ?? null);
    }
    const reg = /^\/classes\/([^/]+)\/(register|registration|registrations)$/.exec(rest);
    if (reg?.[2] === "registrations") return ok({ items: this.state.contestants.get(reg[1]) ?? [] });
    if (reg && this.state.publics.has(reg[1])) {
      const q = this.state.publics.get(reg[1])!;
      if (reg[2] === "registration" && method === "DELETE") {
        const mine = this.state.registrations.get(q.id);
        if (!mine || mine.status !== "confirmed") return fail(404, "You aren’t registered for this quiz.");
        if (mine.method !== "free") return fail(409, "Paid places can’t be given up. If the quiz is cancelled, you get a full refund.");
        Object.assign(mine, { status: "cancelled", cancelledAt: new Date().toISOString() });
        q.registered -= 1;
        return ok(mine);
      }
      // POST register
      this.state.registers.push(body);
      if (this.state.registrations.get(q.id)?.status === "confirmed") return fail(409, "You’re already registered for this quiz.");
      if (q.registered >= q.maxContestants) return fail(409, "This quiz is full.");
      let teamId: string | null = null;
      if (q.kind === "competition") {
        const team = body.teamToken ? q.teams.find((t) => t.token === body.teamToken) : q.teams.find((t) => t.id === body.teamId);
        if (!team) return fail(409, "Choose a team to join.");
        if (team.cap != null && team.members >= team.cap) return fail(409, "That team is full. Choose another one.");
        teamId = team.id;
      }
      const fees = this.fees(q);
      if (!fees) return ok({ status: "confirmed", registration: this.confirm(q, "free", teamId, null) });
      const currency = body.currency as "NGN" | "USD";
      const amount = fees[currency].amount;
      if (body.method === "wallet") {
        const balance = this.state.balance[currency];
        if (balance < amount) {
          return fail(402, "Your wallet doesn’t have enough for the entry fee. Top up or pay by card.", {
            details: { currency, amount, balance, shortfall: Math.round((amount - balance) * 100) / 100 },
          });
        }
        this.state.balance[currency] = balance - amount;
        return ok({ status: "confirmed", registration: this.confirm(q, "wallet", teamId, { status: "paid", amount, currency, refundReason: null }) });
      }
      const whop = this.state.cardGateway === "whop";
      const reference = whop ? `LQW-${this.state.nextId++}` : currency === "USD" ? `cs_test_${this.state.nextId++}` : `LQR-${this.state.nextId++}`;
      this.state.checkouts.set(reference, { quizId: q.id, amount, currency, teamId });
      this.state.registrations.set(q.id, {
        id: `reg-${q.id}`,
        status: "pending",
        method: "card",
        team: null,
        payment: { status: "initiated", amount, currency, refundReason: null },
        registeredAt: null,
        cancelledAt: null,
        isTest: false,
      });
      if (whop) {
        const origin = request.headers()["origin"] ?? "http://localhost";
        const config = `ch_fake${this.state.nextId++}`;
        return ok({
          status: "checkout",
          url: `https://whop.com/checkout/${config}/`,
          gateway: "whop",
          whop: {
            checkoutConfigurationId: config,
            environment: "production",
            returnUrl: `${origin}/quiz-classes/${q.id}?payment=done&gateway=whop&reference=${reference}&currency=${currency}`,
            total: Math.round(amount * 1.05 * 100) / 100,
          },
        });
      }
      return ok({ status: "checkout", url: `https://checkout.fake/${reference}` });
    }

    if (rest === "/config") {
      return ok({ enabled: this.state.canHost, canHost: this.state.canHost, pointsName: "Morgan Points", pointsShort: "MP", pointValue: POINT_VALUE, fees: { entry: 20, rewards: 0 }, limits: LIMITS });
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
        poster: c.poster ?? { style: "auto", hideTitle: false },
        maxContestants: c.maxContestants,
        registered: (c as { registered?: number }).registered ?? 0,
        archivedAt: (c as { archivedAt?: string | null }).archivedAt ?? null,
        updatedAt: new Date().toISOString(),
        ...(this.episodesOf(c).length > 1 ? { showId: c.showId ?? c.id, episode: c.number ?? 1 } : {}),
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

    const match = /^\/classes\/([^/]+)(?:\/(submit|withdraw|fund|cancel|episodes|archive|unarchive|run-again))?$/.exec(rest);
    if (!match) return fail(404, "Not found.");
    const quiz = this.state.classes.get(match[1]);
    if (!quiz) return fail(404, "This quiz class doesn’t exist.");
    const action = match[2];

    if (action === "episodes" && method === "POST") {
      const existing = this.episodesOf(quiz);
      const room = 12 - existing.length;
      const count = Number(body.count);
      if (count > room) return fail(400, `A show can have at most 12 episodes, so you can add ${room} more.`, { field: "count" });
      const latest = existing.map((e) => e.startsAt).filter((s): s is string => Boolean(s)).sort().at(-1);
      if (!latest) return fail(400, "Set when this quiz starts first, so the next episodes can follow it.", { field: "startsAt" });
      const showId = quiz.showId ?? quiz.id;
      existing.forEach((e) => Object.assign(e, { showId, number: e.number ?? 1 }));
      let number = Math.max(...existing.map((e) => e.number ?? 1));
      const created: string[] = [];
      for (let i = 1; i <= count; i++) {
        number += 1;
        // Settings and rewards copied, questions not (the backend does the same).
        const keep = ["title", "description", "coverUrl", "kind", "currency", "sponsor", "durationMinutes", "maxContestants", "pricePoints", "points", "answerSeconds", "turnMode", "teams", "rewards"];
        const settings = Object.fromEntries(keep.map((k) => [k, quiz[k]])) as Partial<FakeClass>;
        const episode = this.addClass({ ...settings, showId, number, startsAt: stepDate(latest, String(body.every), i) });
        created.push(episode.id);
      }
      return ok({ created, series: this.seriesOf(quiz) });
    }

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
      const shared = ["title", "description", "coverUrl", "kind", "currency", "sponsor", "teams"];
      if (this.seriesOf(quiz).sharedLocked && shared.some((k) => k in draft && JSON.stringify(draft[k]) !== JSON.stringify(quiz[k]))) {
        return fail(
          409,
          "The title, description, cover, type, currency, sponsor and teams are shared by every episode and are already approved, so they can’t change. You can still change this episode’s date, questions, rewards and price.",
        );
      }
      const contentChanged =
        ["awaiting_funds", "open"].includes(quiz.status) &&
        JSON.stringify({ ...draft, startsAt: 0, durationMinutes: 0, maxContestants: 0, poster: 0 }) !==
          JSON.stringify(
            Object.fromEntries(Object.keys(draft).concat("poster").map((k) => [k, ["startsAt", "durationMinutes", "maxContestants", "poster"].includes(k) ? 0 : quiz[k]])),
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
    if (action === "archive" || action === "unarchive") {
      if (!["ended", "cancelled", "rejected"].includes(quiz.status)) return fail(409, "Only finished quizzes can be archived.");
      Object.assign(quiz, { archivedAt: action === "archive" ? new Date().toISOString() : null });
      return ok(this.view(quiz));
    }
    if (action === "run-again") {
      const { id: _id, status: _s, version: _v, startsAt: _t, archivedAt: _a, ...copy } = quiz as FakeClass & { archivedAt?: string | null };
      const created = this.addClass({ ...copy, status: "draft", startsAt: null as unknown as string });
      return reply(201, { success: true, data: this.view(created) });
    }
    return fail(404, "Not found.");
  }
}
