/*
 * The jump box's matching, and the lists it searches (M11, B9; docs/design/mvp.md, "The jump box";
 * docs/architecture/ui.md, "The jump box"). Names only: a title matches when it is the name typed,
 * when every word typed starts a word of it, or when the title holds the text as it was typed. The
 * problem left half done comes first when it matches (B2), then an exact name, then word starts,
 * then the titles that only hold the text. The problems are at most eight; the lessons, with their
 * parts, at most five, and only once something is typed.
 */
import { ALGORITHMS, quizAddress, type SubjectId, studyAddress } from "../addresses";
import type { Api, Schemas } from "../api/client";
import { onBlindChange } from "../blind";
import { STATUS_OF } from "../components/StatusDot";
import { partPath } from "../screens/learn/path";
import { nameOf } from "../screens/problems/filters";

type Problem = Schemas["ProblemSummary"];
type Topic = Schemas["PathItem"];
type Deck = Schemas["DeckState"];
type Quiz = Schemas["QuizSummary"];

/** Ctrl K, or Cmd K: the key that opens the jump box. */
export const isJumpKey = (event: KeyboardEvent): boolean =>
  !event.isComposing &&
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  !event.shiftKey &&
  event.key.toLowerCase() === "k";

/** How many problems the jump box shows at once. */
export const MAX_RESULTS = 8;
/** How many lessons and parts of lessons it shows above them. */
export const MAX_LESSONS = 5;
/** How many decks and quizzes it shows, between the lessons and the problems (S15). */
export const MAX_PRACTICE = 5;

/**
 * The items whose title matches `wanted` (already trimmed, and not empty): an exact name first,
 * then word starts, then the titles that only hold the text, each group in the order it came in.
 */
function rankedAll<T>(items: readonly T[], wanted: string, titleOf: (item: T) => string): T[] {
  const typed = nameOf(wanted);
  const exact: T[] = [];
  const starts: T[] = [];
  const holding: T[] = [];
  for (const item of items) {
    const name = nameOf(titleOf(item));
    const everyWordStarts =
      typed.words.length > 0 &&
      typed.words.every((token) => name.words.some((word) => word.startsWith(token)));
    if (name.title === typed.title) exact.push(item);
    else if (everyWordStarts) starts.push(item);
    else if (name.title.includes(typed.title)) holding.push(item);
  }
  return [...exact, ...starts, ...holding];
}

/** What is typed, with its spaces taken as one. */
const typed = (query: string) => query.trim().replace(/\s+/g, " ");

/**
 * The problems whose names match `query`: the one left half done (`halfDone`, its slug) first when
 * it is among them, then an exact name, then word starts, then the titles that only hold the text,
 * at most `MAX_RESULTS`; with nothing typed, every problem matches, in the server's order. The
 * order within each group is the server's. This is where the problems' order is made.
 */
export function jumpResults(
  problems: readonly Problem[],
  query: string,
  halfDone?: string,
): Problem[] {
  const wanted = typed(query);
  const matched =
    wanted === "" ? problems : rankedAll(problems, wanted, (problem) => problem.title);
  const at = halfDone === undefined ? -1 : matched.findIndex(({ slug }) => slug === halfDone);
  const first = matched[at];
  const ordered = at <= 0 || !first ? matched : [first, ...matched.toSpliced(at, 1)];
  return ordered.slice(0, MAX_RESULTS);
}

/** A lesson, or one of its parts, as a row of the jump box. */
export interface LessonHit {
  /** A lesson is a topic's whole lesson; a part is one of its pages. */
  readonly kind: "lesson" | "part";
  /** Unique among the hits: the topic, and for a part its page too. */
  readonly key: string;
  readonly title: string;
  /** The topic it belongs to: a part's second line. */
  readonly topic: string;
  /** The read time in minutes: the lesson's, or the part's. */
  readonly minutes: number;
  /** Where Enter goes: the lesson, or the lesson at that part. */
  readonly to: string;
  /** The topic's state, or for a part whether it is read: the dot on the row. */
  readonly status: "todo" | "progress" | "done";
  /** Its section's name, with more than one subject (S15); none with one, as before. */
  readonly section?: string;
}

/** A subject's path, as the jump box searches it: with sections, each lesson says its own. */
export interface PathSection {
  readonly subject: SubjectId;
  /** The section's name, said on each of its rows; null with one subject. */
  readonly name: string | null;
  readonly topics: readonly Topic[];
}

/** A topic's lesson and its parts as rows, in that order; none for a topic with no page. */
function lessonHits(topic: Topic, subject: SubjectId, section: string | null): LessonHit[] {
  if (topic.lesson.parts.length === 0) return [];
  const named = section === null ? {} : { section };
  const key = subject === ALGORITHMS ? topic.slug : `${subject}/${topic.slug}`;
  const lesson: LessonHit = {
    kind: "lesson",
    key: `lesson:${key}`,
    title: topic.name,
    topic: topic.name,
    minutes: topic.lesson.minutes,
    to: partPath(topic, topic.lesson.parts[0]?.slug ?? "", subject),
    status: STATUS_OF[topic.state],
    ...named,
  };
  const parts = topic.lesson.parts
    .filter((part) => !part.overview)
    .map(
      (part): LessonHit => ({
        kind: "part",
        key: `part:${key}/${part.slug}`,
        title: part.title,
        topic: topic.name,
        minutes: part.minutes,
        to: partPath(topic, part.slug, subject),
        status: part.read ? "done" : "todo",
        ...named,
      }),
    );
  return [lesson, ...parts];
}

/**
 * The lessons whose names match `query`, and the parts of lessons whose titles do: the path's
 * topics in its order, each followed by its parts, ranked as the problems are. A topic with no
 * page has no lesson to read, so it is not offered, and a part that is the overview is its topic's
 * own row. Nothing typed gives none, so that the first row stays the first problem.
 */
export function jumpLessons(topics: readonly Topic[], query: string): LessonHit[] {
  return jumpSectionLessons([{ subject: ALGORITHMS, name: null, topics }], query);
}

/**
 * The lessons and parts of every section's path that match `query` (S15), ranked together as
 * `jumpLessons` ranks one path's, the sections in their order; each row says its section.
 */
export function jumpSectionLessons(sections: readonly PathSection[], query: string): LessonHit[] {
  const wanted = typed(query);
  if (wanted === "") return [];
  const hits = sections.flatMap(({ subject, name, topics }) =>
    topics.flatMap((topic) => lessonHits(topic, subject, name)),
  );
  return rankedAll(hits, wanted, (hit) => hit.title).slice(0, MAX_LESSONS);
}

/** A deck of flashcards or a quiz, as a row of the jump box (S15). */
export interface PracticeHit {
  readonly kind: "deck" | "quiz";
  readonly key: string;
  /** The deck's topic, or the quiz's title. */
  readonly title: string;
  /** Its section's name. */
  readonly section: string;
  /** What the row says after its section: "flashcards · 3 due", "quiz · best 7 of 10". */
  readonly detail: string;
  /** Where Enter goes: a session of the deck, or the quiz. */
  readonly to: string;
  readonly status: "todo" | "progress" | "done";
}

/**
 * The decks and quizzes whose names match `query`: the decks in their order, then the quizzes,
 * ranked as the problems are, at most `MAX_PRACTICE`. A deck opens a session of its due cards, or
 * of every card when none is due. Nothing typed gives none. `sectionOf` names a subject's section.
 */
export function jumpPractice(
  decks: readonly Deck[],
  quizzes: readonly Quiz[],
  query: string,
  sectionOf: (subject: SubjectId) => string,
): PracticeHit[] {
  const wanted = typed(query);
  if (wanted === "") return [];
  const deckHits = decks.map(
    (deck): PracticeHit => ({
      kind: "deck",
      key: `deck:${deck.subject}/${deck.topic}`,
      title: deck.name,
      section: sectionOf(deck.subject),
      detail:
        deck.due > 0
          ? `flashcards · ${deck.due} due`
          : `flashcards · ${deck.cards} ${deck.cards === 1 ? "card" : "cards"}`,
      to: studyAddress(deck.subject, deck.topic, deck.due > 0 ? undefined : { all: true }),
      status:
        deck.cards > 0 && deck.known === deck.cards
          ? "done"
          : deck.new < deck.cards
            ? "progress"
            : "todo",
    }),
  );
  const quizHits = quizzes.map(
    (quiz): PracticeHit => ({
      kind: "quiz",
      key: `quiz:${quiz.slug}`,
      title: quiz.title,
      section: sectionOf(quiz.subject),
      detail: quiz.best
        ? `quiz · best ${quiz.best.score} of ${quiz.best.questions}`
        : "quiz · not taken",
      to: quizAddress(quiz.slug),
      status: quiz.passed ? "done" : quiz.attempts > 0 ? "progress" : "todo",
    }),
  );
  return rankedAll([...deckHits, ...quizHits], wanted, (hit) => hit.title).slice(0, MAX_PRACTICE);
}

/*
 * The problems the jump box read last, once per `Api`, in the server's own order: the next time it
 * opens it shows them at once, and reads them again behind what it shows. (Problems reads them in
 * path order, which groups them by topic, so it does not leave its list here.) Switching the hidden topics drops them: what each problem may show (`topics_hidden`) has changed,
 * and a topic must not flash on a row before the fresh list comes in.
 */
const known = new WeakMap<Api, readonly Problem[]>();
const watched = new WeakSet<Api>();
/** The path's topics it read last, kept the same way: the lessons and their parts come from them. */
const knownTopics = new WeakMap<Api, readonly Topic[]>();

export function cachedProblems(api: Api): readonly Problem[] | undefined {
  return known.get(api);
}

export function rememberProblems(api: Api, problems: readonly Problem[]): void {
  if (!watched.has(api)) {
    watched.add(api);
    onBlindChange(api, () => known.delete(api));
  }
  known.set(api, problems);
}

export function cachedTopics(api: Api): readonly Topic[] | undefined {
  return knownTopics.get(api);
}

export function rememberTopics(api: Api, topics: readonly Topic[]): void {
  knownTopics.set(api, topics);
}

/** What the other sections give the jump box (S15): their paths, the decks and the quizzes. */
export interface SectionsRead {
  readonly paths: readonly PathSection[];
  readonly decks: readonly Deck[];
  readonly quizzes: readonly Quiz[];
}

const knownSections = new WeakMap<Api, SectionsRead>();

export function cachedSections(api: Api): SectionsRead | undefined {
  return knownSections.get(api);
}

export function rememberSections(api: Api, read: SectionsRead): void {
  knownSections.set(api, read);
}
