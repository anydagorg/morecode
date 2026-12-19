/*
 * The review queue of the mock API: the rules of `docs/architecture/core.md` as far as a screen can
 * tell them apart. A test says what is due by changing `data.reviews`.
 */
import type { Schemas } from "./client";
import { json, type MockHandler, type MockProblem, refuse } from "./mock";
import { mockQueue } from "./mockDecks";

export type MockReview = Omit<Schemas["Review"], "problem">;

const DAY = 86_400_000;
/** The day the mock's days are counted from: one that stays the same in a test, today in the app. */
export const TODAY =
  import.meta.env.MODE === "mock" ? Math.floor(Date.now() / DAY) * DAY : Date.UTC(2026, 11, 1);
/** Day 1, Day 3, Day 7 and Day 30: the days each step waits. */
const STEPS = [1, 3, 7, 30];
const ORDER = { easy: 0, medium: 1, hard: 2 };

const onDay = (days: number) => new Date(TODAY + days * DAY).toISOString().slice(0, 10);

const UNSOLVED: MockReview = {
  state: "unsolved",
  day: null,
  days: null,
  step: null,
  if_passed: null,
  mastered_on: null,
  by_hand: false,
  started_at: null,
  solved_at: null,
  solve_time_seconds: null,
  struggles: [],
};

/** What passing the review at step `step` (0 to 3) gives. */
export function ifPassed(step: number): Schemas["IfPassed"] {
  const next = STEPS[step + 1];
  return next === undefined ? { kind: "mastered" } : { kind: "next_step", days: next };
}

/**
 * A problem that comes back in `days` days, or is due when that is 0 or less, on step `step` (0 to
 * 3, Day 1 to Day 30; Day 3 unless said).
 */
export function mockReview(days: number, more: Partial<MockReview> = {}): MockReview {
  const step = more.step === undefined ? 1 : more.step;
  return {
    ...UNSOLVED,
    ...backIn(days),
    step,
    if_passed: step === null ? null : ifPassed(step),
    solved_at: TODAY + (days - (STEPS[step ?? 0] ?? 1)) * DAY,
    ...more,
  };
}

/** A problem mastered `daysAgo` days ago: no step and no date. */
export function mockMastered(daysAgo: number): MockReview {
  return {
    ...UNSOLVED,
    state: "finished",
    mastered_on: onDay(-daysAgo),
    solved_at: TODAY - daysAgo * DAY,
  };
}

/** What the review routes read and write. */
export interface ReviewData {
  problems: MockProblem[];
  drafts: Map<string, Schemas["Draft"]>;
  submissions: Schemas["SubmissionDetail"][];
  /** By slug; a problem without one is not solved. */
  reviews: Map<string, MockReview>;
  /** Newest first. */
  notRun: Schemas["NotRunDetail"][];
}

export function mockReviews(
  data: ReviewData,
  answered: (problem: MockProblem) => Schemas["ProblemSummary"],
  starterOf: (problem: MockProblem) => string,
  now: () => number,
  /** The decks with cards due, in the path's order: rows of today's queue too (S11). */
  dueDecks: () => readonly Schemas["DeckState"][] = () => [],
) {
  /** What was opened since the last solve, by slug. */
  const opened = new Map<string, Set<Schemas["Struggle"]>>();
  let doneToday = 0;

  const view = (problem: MockProblem): Schemas["Review"] => ({
    problem: answered(problem),
    ...(data.reviews.get(problem.slug) ?? UNSOLVED),
  });

  /** Keeps the draft if it was never run; returns its id. */
  const keep = (problem: MockProblem): number | null => {
    const { slug } = problem;
    const code = data.drafts.get(slug)?.code ?? "";
    const ran = data.submissions.some((one) => one.slug === slug && one.code === code);
    if (!code.trim() || ran || code === starterOf(problem)) return null;
    const last = data.notRun.find((one) => one.slug === slug);
    if (last?.code === code) return last.id;
    const id = data.notRun.length + 1;
    data.notRun.unshift({ id, slug, language: "python", code, created_at: now() });
    return id;
  };

  /** An accepted Submit: the first of the day moves the problem on. */
  const solved = (slug: string, seconds: number | null) => {
    const before = data.reviews.get(slug) ?? UNSOLVED;
    if (before.solved_at !== null && before.solved_at >= TODAY) return;
    const struggles = [...(opened.get(slug) ?? [])];
    opened.delete(slug);
    // A first solve starts at Day 1, clean or not; a struggle goes back there; a clean review on
    // its day goes one step on, and one before it keeps the step.
    const at = before.step ?? STEPS.length;
    const clean = before.state === "unsolved" ? 0 : before.state === "due" ? at + 1 : at;
    const step = struggles.length > 0 ? 0 : clean;
    if (before.state === "due") doneToday += 1;
    const solve = { solved_at: now(), solve_time_seconds: seconds, struggles };
    data.reviews.set(
      slug,
      step >= STEPS.length
        ? { ...UNSOLVED, ...solve, state: "finished", mastered_on: before.mastered_on ?? onDay(0) }
        : mockReview(STEPS[step] ?? 1, { ...solve, step }),
    );
  };

  const forProblem =
    (
      answer: (problem: MockProblem, request: Request) => Response | Promise<Response>,
    ): MockHandler =>
    (request, { slug = "" }) => {
      const problem = data.problems.find((one) => one.slug === slug);
      if (!problem) return refuse(404, "unknown_problem", `there is no problem \`${slug}\``);
      return answer(problem, request);
    };

  /** What is due today and every other date, as `GET /api/reviews` answers. */
  const queue = (): Schemas["Reviews"] => {
    const mastered = data.problems
      .map(view)
      .filter((one) => one.state === "finished")
      .sort(
        (a, b) =>
          (b.mastered_on ?? "").localeCompare(a.mastered_on ?? "") ||
          a.problem.title.localeCompare(b.problem.title),
      );
    const dated = data.problems
      .map(view)
      .filter((one) => one.days !== null)
      .sort(
        (a, b) =>
          (a.days ?? 0) - (b.days ?? 0) ||
          ORDER[a.problem.difficulty] - ORDER[b.problem.difficulty] ||
          a.problem.title.localeCompare(b.problem.title),
      );
    const due = dated.filter((one) => one.state === "due").length;
    const today = Math.max(0, Math.min(due, 5 - doneToday));
    const queue = mockQueue(dated.slice(0, today), dueDecks());
    return {
      queue,
      due: queue.length,
      today: dated.slice(0, today),
      coming: dated.slice(today),
      mastered,
    };
  };

  const routes: [string, MockHandler][] = [
    ["GET /api/reviews", () => json(queue())],
    ["GET /api/reviews/{slug}", forProblem((problem) => json(view(problem)))],
    [
      "PUT /api/reviews/{slug}",
      forProblem(async (problem, request) => {
        const { date } = (await request.json()) as Schemas["ReviewDate"];
        const before = view(problem);
        if (before.solved_at === null) {
          return refuse(422, "not_solved", `\`${problem.slug}\` is not solved yet`);
        }
        const { problem: _, ...review } = before;
        const days = /^\d+d$/.test(date)
          ? Number.parseInt(date, 10)
          : (Date.parse(date) - TODAY) / DAY;
        const none = { day: null, days: null };
        let next: Pick<MockReview, "state" | "day" | "days">;
        if (date === "never") next = { state: "never", ...none };
        else if (date !== "auto") next = backIn(days);
        else if (review.step === null) next = { state: "finished", ...none };
        else
          next = backIn(Math.round((before.solved_at - TODAY) / DAY) + (STEPS[review.step] ?? 1));
        if (next.days !== null && !(next.days >= 0)) {
          return refuse(422, "invalid_review_date", `\`${date}\` is no date`);
        }
        data.reviews.set(problem.slug, { ...review, ...next, by_hand: date !== "auto" });
        return json(view(problem));
      }),
    ],
    [
      "POST /api/reviews/{slug}/start",
      forProblem((problem) => {
        const review = data.reviews.get(problem.slug);
        const started = review?.state === "due" && review.started_at === null;
        let notRun: number | null = null;
        if (review && started) {
          notRun = keep(problem);
          data.drafts.delete(problem.slug);
          opened.delete(problem.slug);
          data.reviews.set(problem.slug, { ...review, started_at: now() });
        }
        return json({
          started,
          not_run: notRun,
          review: view(problem),
          draft: data.drafts.get(problem.slug) ?? { code: starterOf(problem), saved_at: null },
        } satisfies Schemas["StartedReview"]);
      }),
    ],
    [
      "POST /api/reviews/{slug}/opened",
      forProblem(async ({ slug }, request) => {
        const { what, submission, not_run } = (await request.json()) as Schemas["Opened"];
        const review = data.reviews.get(slug) ?? UNSOLVED;
        const set = opened.get(slug) ?? new Set();
        if (what === "submission") {
          const made =
            submission == null
              ? data.notRun.find(({ id }) => id === not_run)
              : data.submissions.find(({ id }) => id === submission);
          if (!made) return refuse(404, "unknown_submission", "there is no such submission");
          if (review.started_at !== null && made.created_at <= review.started_at) {
            set.add("older_code");
          }
        } else {
          set.add(what);
        }
        if (review.solved_at === null || review.solved_at < TODAY) opened.set(slug, set);
        return new Response(null, { status: 204 });
      }),
    ],
    [
      "GET /api/not-run",
      (request) => {
        const slug = new URL(request.url).searchParams.get("slug");
        return json(
          data.notRun
            .filter((one) => slug === null || one.slug === slug)
            .map(({ code: _, ...one }) => one satisfies Schemas["NotRun"]),
        );
      },
    ],
    [
      "GET /api/not-run/{id}",
      (_request, { id = "" }) => {
        const found = data.notRun.find((one) => String(one.id) === id);
        if (!found) return refuse(404, "unknown_not_run", `there is no code \`${id}\``);
        return json(found);
      },
    ],
  ];
  return { routes, keep, solved, queue };
}

function backIn(days: number): Pick<MockReview, "state" | "day" | "days"> {
  return { state: days > 0 ? "coming" : "due", day: onDay(days), days };
}
