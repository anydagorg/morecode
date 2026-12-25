/*
 * What Home reads, from the mock's own problems, drafts, submissions and lessons: the activity of
 * each day with the streak (`GET /api/activity`) and the steps of each subject's area (`GET /api/today`).
 * The rules are the server's (`docs/architecture/core.md`) as far as a screen can tell them apart;
 * a test that needs exact numbers sets its own with `on`.
 */
import type { Schemas } from "./client";
import { json, type MockHandler, type MockProblem, refuse } from "./mock";
import { SUBJECT_NAMES } from "./mockPacks";
import { TODAY } from "./mockReviews";

const DAY = 86_400_000;
const isoOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
/** The dev server (`npm run dev:mock`) lives in the user's days; a test in the mock's own, which are UTC's. */
const DEV = import.meta.env.MODE === "mock";
/** A moment's day, as a number of days since the epoch. */
const dayOf = (ms: number) => {
  if (!DEV) return Math.floor(ms / DAY);
  const date = new Date(ms);
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY);
};
/** Time-stamps are moments; a draft's `saved_at` in a test is only a counter. */
const isMoment = (at: number) => at > 1e11;

export interface HomeData {
  problems: readonly MockProblem[];
  submissions: readonly Schemas["SubmissionDetail"][];
  drafts: ReadonlyMap<string, Schemas["Draft"]>;
  /** The lessons, each with the moment it was marked read, if it was. */
  wiki: readonly { read_at?: number | null }[];
}

export interface HomeSources {
  /** The subjects the installed packs teach: an area for each, Algorithms first. */
  subjects: readonly Schemas["Subject"][];
  /** Every deck, in the path's order. */
  decks: () => readonly Schemas["DeckState"][];
  /** What is due for review today, as `GET /api/reviews` lists it. */
  reviews: () => readonly Schemas["Review"][];
  /** The learning path's topics, in its order. */
  topics: () => readonly Schemas["PathItem"][];
  /** The first lesson of a topic. */
  lesson: (topic: string) => Schemas["WikiPageSummary"] | null;
}

type Counts = { solved: number; reviewed: number; read: number };

/** What was done on each day, by day number: a first accepted Submit solves, a later day reviews. */
function perDay({ submissions, wiki }: HomeData): Map<number, Counts> {
  const days = new Map<number, Counts>();
  const on = (day: number) => {
    const found = days.get(day) ?? { solved: 0, reviewed: 0, read: 0 };
    days.set(day, found);
    return found;
  };
  const accepted = new Map<string, Set<number>>();
  for (const one of [...submissions].sort((a, b) => a.id - b.id)) {
    if (one.mode !== "submit" || one.verdict !== "accepted") continue;
    const seen = accepted.get(one.slug) ?? new Set<number>();
    const day = dayOf(one.created_at);
    if (seen.size === 0) on(day).solved += 1;
    else if (!seen.has(day)) on(day).reviewed += 1;
    seen.add(day);
    accepted.set(one.slug, seen);
  }
  for (const { read_at } of wiki) if (read_at) on(dayOf(read_at)).read += 1;
  return days;
}

/** How many cards the decks have, and how many are known. */
const cardsOf = (decks: readonly Schemas["DeckState"][]) => ({
  cards: decks.reduce((all, deck) => all + deck.cards, 0),
  cards_known: decks.reduce((all, deck) => all + deck.known, 0),
});

const done = (counts: Counts | undefined) =>
  counts ? counts.solved + counts.reviewed + counts.read : 0;

export function mockHome(data: HomeData, sources: HomeSources): [string, MockHandler][] {
  /** Today, as a number of days since the epoch. */
  const today = () => dayOf(DEV ? Date.now() : TODAY);
  /** The day `at` back from today (0 is today), as the server's `Day`. */
  const dayAt = (found: Map<number, Counts>, back: number): Schemas["Day"] => {
    const day = today() - back;
    const counts = found.get(day) ?? { solved: 0, reviewed: 0, read: 0 };
    // The mock's cards and quizzes are not counted here.
    return { date: isoOf(day), ...counts, cards: 0, quizzes: 0, amount: done(counts) };
  };
  const activity = (weeks: number): Schemas["Activity"] => {
    const found = perDay(data);
    const days = Array.from({ length: weeks * 7 }, (_, at) => dayAt(found, weeks * 7 - 1 - at));
    // The streak counts every day there is, not only those listed (`longest` is the longest ever).
    const every = Array.from({ length: 53 * 7 }, (_, at) => dayAt(found, 53 * 7 - 1 - at));
    let current = 0;
    let at = every.length - 1;
    // Nothing yet today does not break a run that reached yesterday.
    if (done(every[at]) === 0) at -= 1;
    while (at >= 0 && done(every[at]) > 0) {
      current += 1;
      at -= 1;
    }
    let longest = 0;
    let run = 0;
    for (const day of every) {
      run = done(day) > 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    return {
      days,
      streak: { current, longest, today_done: done(every.at(-1)) > 0 },
    };
  };

  const area = (): Schemas["Area"] => {
    const found = perDay(data);
    const monday = today() - ((today() + 3) % 7);
    let thisWeek = 0;
    for (let day = monday; day <= today(); day += 1) thisWeek += found.get(day)?.solved ?? 0;

    const steps: Schemas["Step"][] = [];
    const due = sources.reviews();
    const decks = sources.decks().filter((deck) => deck.subject === "algorithms");
    if (due.length > 0 || decks.length > 0) {
      steps.push({
        kind: "review",
        problems: [...due],
        decks: decks.filter((deck) => deck.due > 0),
        ...(DEV && due.length > 0 && { estimate_seconds: due.length * 300 }),
      });
    }
    const worked = data.problems
      .filter((problem) => problem.status !== "solved")
      .flatMap((problem) => {
        const draft = data.drafts.get(problem.slug);
        const submits = data.submissions.filter((one) => one.slug === problem.slug);
        const draftAt = draft && isMoment(draft.saved_at ?? 0) ? draft.saved_at : null;
        if (!draft && submits.length === 0) return [];
        const last = Math.max(draftAt ?? 0, ...submits.map((one) => one.created_at));
        return [{ problem, draftAt, last }];
      })
      .sort((a, b) => b.last - a.last)[0];
    if (worked) {
      const { problem, draftAt, last } = worked;
      steps.push({
        kind: "continue",
        problem: { ...problem, topics_hidden: false },
        last_worked_at: last,
        ...(draftAt !== null && { draft_saved_at: draftAt }),
        ...(DEV && { usual_seconds: 2400 }),
      });
    }
    const next = sources.topics().find((topic) => topic.total > 0 && topic.solved < topic.total);
    if (next) {
      steps.push({
        kind: "next_topic",
        topic: next.name,
        solved: next.solved,
        total: next.total,
        lesson: sources.lesson(next.name),
      });
    }
    return {
      id: "algorithms",
      name: "Algorithms",
      solved: data.problems.filter((problem) => problem.status === "solved").length,
      total: data.problems.length,
      solved_this_week: thisWeek,
      ...cardsOf(decks),
      steps,
    };
  };

  /** The area of a subject with no problems: its decks (every problem is Algorithms'). */
  const deckArea = (subject: Schemas["Subject"]): Schemas["Area"] => {
    const decks = sources.decks().filter((deck) => deck.subject === subject);
    const due = [...decks]
      .filter((deck) => deck.due > 0)
      .sort((a, b) => (a.due_days ?? 0) - (b.due_days ?? 0));
    return {
      id: subject,
      name: SUBJECT_NAMES[subject],
      solved: 0,
      total: 0,
      solved_this_week: 0,
      ...cardsOf(decks),
      steps: due.length > 0 ? [{ kind: "review", problems: [], decks: due }] : [],
    };
  };

  return [
    [
      "GET /api/activity",
      (request) => {
        const wanted = new URL(request.url).searchParams.get("weeks");
        const weeks = wanted === null ? 16 : Number(wanted);
        if (!Number.isInteger(weeks) || weeks < 1 || weeks > 53) {
          return refuse(422, "invalid_weeks", "weeks must be from 1 to 53");
        }
        return json(activity(weeks));
      },
    ],
    [
      "GET /api/today",
      () =>
        json({
          areas: [
            area(),
            ...sources.subjects.filter((subject) => subject !== "algorithms").map(deckArea),
          ],
        } satisfies Schemas["Today"]),
    ],
  ];
}
