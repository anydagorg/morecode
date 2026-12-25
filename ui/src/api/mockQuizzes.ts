/*
 * The quizzes of the mock (`GET /api/quizzes` and the routes under it): the sample System design
 * pack's `choosing-a-cache`, ten questions so that the pass line (8 of 10) can be tried, and
 * `when-the-cache-is-full`, two questions that both link to one lesson part, so that it belongs to
 * that part (P5). Scored by
 * the server's rules (`docs/architecture/core.md`, "Quizzes"): the best attempt is the most right,
 * the first of equals, and 80 % or more passes. Attempts last as long as the mock.
 */
import type { Schemas } from "./client";
import { json, type MockHandler, refuse } from "./mock";

export const PASS_PERCENT = 80;

interface MockQuestion {
  question: string;
  choices: string[];
  answer: number;
  why: string;
  part: string | null;
}

export interface MockQuiz {
  slug: string;
  pack: string;
  subject: Schemas["Subject"];
  title: string;
  topic: string;
  questions: MockQuestion[];
}

/** The sample System design pack's quizzes. */
export function sampleQuizzes(): MockQuiz[] {
  const q = (
    question: string,
    choices: string[],
    answer: number,
    why: string,
    part: string | null,
  ): MockQuestion => ({ question, choices, answer, why, part });
  return [
    {
      slug: "choosing-a-cache",
      pack: "system-design",
      subject: "system-design",
      title: "Choosing a cache",
      topic: "Caching",
      questions: [
        q(
          "What does a cache keep?",
          [
            "A copy of what is read often, nearer to the reader",
            "The only copy of the data",
            "Every write, until the database is ready for it",
            "The requests that failed, to try them again",
          ],
          0,
          "A cache holds copies: the database still has the original, which is why a copy can go stale.",
          "caching",
        ),
        q(
          "When does a cache help most?",
          [
            "When each thing is written about as often as it is read",
            "When the same things are read far more often than they change",
            "When every read must see the latest write",
            "When nothing is ever read twice",
          ],
          1,
          "A copy pays for itself when it is read many times before the original changes.",
          "caching#when-it-helps",
        ),
        q(
          "Which requirement do you check before adding a cache?",
          [
            "How many servers there are",
            "Which language the service is written in",
            "How out of date an answer may be",
            "How many users sign up each day",
          ],
          2,
          "A cache answers with a copy, so the requirements must say how stale is too stale.",
          "requirements#what-it-must-be",
        ),
        q(
          "What makes a cached copy stale?",
          [
            "The original changes after the copy was made",
            "The copy is read too often",
            "The cache is on another machine",
            "The copy is larger than the original",
          ],
          0,
          "A copy is stale once it no longer matches the original it was taken from.",
          "cache-invalidation",
        ),
        q(
          "An entry has a time to live. What happens when it runs out?",
          [
            "The database deletes the original",
            "The entry is read again from the original",
            "The cache refuses every read until it restarts",
            "Nothing: a time to live only counts reads",
          ],
          1,
          "After its time to live, an entry is read again, so it is never staler than that time.",
          "cache-invalidation",
        ),
        q(
          "Which write keeps reads right after a write fresh?",
          [
            "Writing around: the database only",
            "Writing to the cache only, and the database later",
            "Writing through: the cache and the database together",
          ],
          2,
          "Writing through updates both at once, so the next read finds the new value in the cache.",
          "cache-invalidation#write-through-write-around",
        ),
        q(
          "With writing around, what fills the cache?",
          [
            "The write itself",
            "The next read of what was written",
            "A job that copies the whole database each night",
          ],
          1,
          "Writing around leaves the cache alone, so the first read after the write misses and fills it.",
          "cache-invalidation#write-through-write-around",
        ),
        q(
          "Why must a cache evict entries?",
          [
            "It has less room than the database",
            "An entry goes stale as soon as it is read",
            "The database asks it to",
            "Entries slow each other down",
          ],
          0,
          "A cache is smaller than what it copies, so something must go when a new entry comes in.",
          "cache-eviction",
        ),
        q(
          "Which entry does least recently used evict?",
          ["The one written last", "The largest one", "The one read longest ago", "One at random"],
          2,
          "Least recently used evicts the entry read longest ago.",
          "cache-eviction#least-recently-used",
        ),
        q(
          "Why does least recently used fit most workloads?",
          [
            "It never evicts anything",
            "What was read lately is usually read again soon",
            "It keeps the cache and the database in step",
            "It needs no memory of what was read",
          ],
          1,
          "Most workloads read again what they read lately, so the entry read longest ago is the one least likely to be needed.",
          "cache-eviction#least-recently-used",
        ),
      ],
    },
    {
      slug: "when-the-cache-is-full",
      pack: "system-design",
      subject: "system-design",
      title: "When the cache is full",
      topic: "Caching",
      questions: [
        q(
          "Why must a cache evict at all?",
          [
            "It has less room than the database",
            "Its entries go stale",
            "The database asks it to",
            "It never needs to",
          ],
          0,
          "A cache is smaller than what it copies, so a new entry needs an old one to go.",
          "cache-eviction",
        ),
        q(
          "Which entry does least recently used evict?",
          ["The one written last", "The largest one", "The one read longest ago", "One at random"],
          2,
          "Least recently used evicts the entry read longest ago.",
          "cache-eviction#least-recently-used",
        ),
      ],
    },
  ];
}

/** The page every question of `quiz` links to (a `#section` aside), or null, as the server says. */
function partOf(quiz: MockQuiz): string | null {
  const pages = quiz.questions.map((question) => question.part?.split("#")[0] ?? null);
  const [first] = pages;
  return first != null && pages.every((page) => page === first) ? first : null;
}

/** Whether `score` of `questions` passes: 80 % or more. */
export const passes = (score: number, questions: number) =>
  questions > 0 && score * 100 >= questions * PASS_PERCENT;

/** The quiz routes, over attempts kept for as long as the mock; `now` stamps each one. */
export function mockQuizzes(
  now: () => number,
  all: readonly MockQuiz[] = sampleQuizzes(),
): [string, MockHandler][] {
  const attempts = new Map<string, Schemas["Score"][]>();
  const best = (slug: string) =>
    (attempts.get(slug) ?? []).reduce<Schemas["Score"] | null>(
      (found, one) =>
        found === null || one.score * found.questions > found.score * one.questions ? one : found,
      null,
    );
  const summary = (quiz: MockQuiz): Schemas["QuizSummary"] => {
    const top = best(quiz.slug);
    return {
      slug: quiz.slug,
      pack: quiz.pack,
      subject: quiz.subject,
      title: quiz.title,
      topic: quiz.topic,
      question_count: quiz.questions.length,
      part: partOf(quiz),
      attempts: attempts.get(quiz.slug)?.length ?? 0,
      best: top,
      passed: top?.passed ?? false,
      pass_percent: PASS_PERCENT,
    };
  };
  const checked = (
    question: MockQuestion,
    number: number,
    choice: number,
  ): Schemas["CheckedAnswer"] => ({
    number,
    choice,
    answer: question.answer,
    right: choice === question.answer,
    why: question.why,
    part: question.part,
  });
  const unknown = (slug: string) => refuse(404, "unknown_quiz", `there is no quiz \`${slug}\``);
  const invalid = (message: string) => refuse(422, "invalid_answers", message);
  const find = (slug: string) => all.find((quiz) => quiz.slug === slug);

  return [
    [
      "GET /api/quizzes",
      (request) => {
        const params = new URL(request.url).searchParams;
        const subject = params.get("subject");
        const topic = params.get("topic")?.toLowerCase();
        return json(
          all
            .filter((quiz) => subject === null || quiz.subject === subject)
            .filter((quiz) => topic === undefined || quiz.topic.toLowerCase() === topic)
            .map(summary),
        );
      },
    ],
    [
      "GET /api/quizzes/{slug}",
      (_request, { slug = "" }) => {
        const quiz = find(slug);
        if (!quiz) return unknown(slug);
        return json({
          ...summary(quiz),
          questions: quiz.questions.map((question, at) => ({
            number: at + 1,
            question: question.question,
            choices: question.choices,
          })),
        } satisfies Schemas["Quiz"]);
      },
    ],
    [
      "POST /api/quizzes/{slug}/check",
      async (request, { slug = "" }) => {
        const quiz = find(slug);
        if (!quiz) return unknown(slug);
        const { number, choice } = (await request.json()) as Schemas["AnswerToCheck"];
        const question = quiz.questions[number - 1];
        if (!question) {
          return invalid(
            `the quiz has ${quiz.questions.length} questions; there is no question ${number}`,
          );
        }
        if (choice >= question.choices.length) {
          return invalid(
            `question ${number} has ${question.choices.length} choices, from 0 to ${question.choices.length - 1}; there is no choice ${choice}`,
          );
        }
        return json(checked(question, number, choice));
      },
    ],
    [
      "POST /api/quizzes/{slug}/attempts",
      async (request, { slug = "" }) => {
        const quiz = find(slug);
        if (!quiz) return unknown(slug);
        const { answers } = (await request.json()) as Schemas["NewAttempt"];
        if (answers.length !== quiz.questions.length) {
          return invalid(
            `the quiz has ${quiz.questions.length} questions, and ${answers.length} answers were given: answer each once`,
          );
        }
        const far = quiz.questions.findIndex(
          (question, at) => (answers[at] ?? 0) >= question.choices.length,
        );
        if (far >= 0) {
          const choices = quiz.questions[far]?.choices.length ?? 0;
          return invalid(
            `question ${far + 1} has ${choices} choices, from 0 to ${choices - 1}; there is no choice ${answers[far]}`,
          );
        }
        const results = quiz.questions.map((question, at) =>
          checked(question, at + 1, answers[at] ?? 0),
        );
        const score = results.filter((one) => one.right).length;
        const before = best(slug);
        const attempt: Schemas["Score"] = {
          score,
          questions: quiz.questions.length,
          passed: passes(score, quiz.questions.length),
          taken_at: now(),
        };
        attempts.set(slug, [...(attempts.get(slug) ?? []), attempt]);
        return json(
          {
            quiz: summary(quiz),
            attempt,
            new_best:
              before !== null &&
              attempt.score * before.questions > before.score * attempt.questions,
            results,
          } satisfies Schemas["QuizResult"],
          201,
        );
      },
    ],
  ];
}
