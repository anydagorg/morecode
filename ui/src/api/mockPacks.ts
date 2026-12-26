/*
 * The packs of the mock that teach a subject with no problems: what `mock.ts` makes a path, pages,
 * decks and quizzes of. System design's is the sample pack, put together from `mock.ts`,
 * `mockDecks.ts` and `mockQuizzes.ts`; the two here are the server tests' packs whose paths have
 * topics of the same names (`testdata/same-topics/`).
 */
import type { Schemas } from "./client";
import type { CardText } from "./mockDecks";
import type { MockQuiz } from "./mockQuizzes";

type Subject = Schemas["Subject"];

/** Each subject's name, as the server says it. */
export const SUBJECT_NAMES: Readonly<Record<Subject, string>> = {
  algorithms: "Algorithms",
  "system-design": "System design",
  "data-engineering": "Data engineering",
  "machine-learning": "Machine learning",
};

export interface MockPackPage {
  readonly slug: string;
  readonly title: string;
  readonly topic: string;
  readonly markdown: string;
  /** What an overview says of its topic; null on any other page. */
  readonly overview: string | null;
}

export interface MockPack {
  readonly pack: string;
  /** The learning path: each topic with the ones it comes after, in the file's order. */
  readonly topics: readonly (readonly [string, ...string[]])[];
  /** The path's groups, by the first topic of each. */
  readonly groups: readonly (readonly [string, string])[];
  /** The wiki pages, in the server's order: each topic's overview first. */
  readonly pages: readonly MockPackPage[];
  /** The flashcards, by the topic's name. */
  readonly decks: ReadonlyMap<string, readonly CardText[]>;
  readonly quizzes: readonly MockQuiz[];
}

/** The packs of the installed subjects that have no problems. */
export type MockPacks = Partial<Record<Subject, MockPack>>;

/**
 * The name a deck goes by in `createMockApi({ cards })`: its topic's for System design, and
 * `<subject>/<topic>` for another subject, which may have a topic of the same name.
 */
export const deckName = (subject: Subject, topic: string): string =>
  subject === "system-design" ? topic : `${subject}/${topic}`;

/** One of the two small packs: Foundations in two parts and Case studies, each with its cards. */
function small(
  subject: "system-design" | "data-engineering",
  text: {
    /** The pages: Foundations' overview, its second part and Case studies' overview. */
    foundations: MockPackPage;
    second: MockPackPage;
    caseStudies: MockPackPage;
    /** Foundations' cards, then Case studies' one. */
    cards: readonly CardText[];
    caseCard: CardText;
    quiz: Omit<MockQuiz, "pack" | "subject" | "topic">;
  },
): MockPack {
  const pack = `${subject}-small`;
  return {
    pack,
    topics: [["Foundations"], ["Case studies", "Foundations"]],
    groups: [
      ["Foundations", "Foundations"],
      ["Case studies", "Case studies"],
    ],
    pages: [text.foundations, text.second, text.caseStudies],
    decks: new Map([
      ["Foundations", text.cards],
      ["Case studies", [text.caseCard]],
    ]),
    quizzes: [{ ...text.quiz, pack, subject, topic: "Foundations" }],
  };
}

export const SYSTEM_DESIGN_SMALL: MockPack = small("system-design", {
  foundations: {
    slug: "sd-foundations",
    title: "System design foundations",
    topic: "Foundations",
    markdown: "Agree on what the system must do before how.",
    overview: "Where System design starts",
  },
  second: {
    slug: "sd-estimates",
    title: "Estimates",
    topic: "Foundations",
    markdown: "Round the numbers: a day has about 100,000 seconds.",
    overview: null,
  },
  caseStudies: {
    slug: "sd-case-studies",
    title: "System design case studies",
    topic: "Case studies",
    markdown: "Each design starts from its requirements.",
    overview: "System design, put to work",
  },
  cards: [
    {
      id: "sd-ask-first",
      part: "sd-foundations",
      question: "What comes before a design?",
      answer: "Its requirements.",
    },
    {
      id: "sd-day",
      part: "sd-estimates",
      question: "How many seconds are in a day, rounded?",
      answer: "About 100,000.",
    },
  ],
  caseCard: {
    id: "sd-case",
    part: "sd-case-studies",
    question: "What does each design start from?",
    answer: "Its requirements.",
  },
  quiz: {
    slug: "sd-basics",
    title: "System design basics",
    questions: [
      {
        question: "How many seconds are in a day, rounded?",
        choices: ["About 100,000", "About 10,000"],
        answer: 0,
        why: "86,400 rounds to 100,000.",
        part: "sd-estimates",
      },
    ],
  },
});

export const DATA_ENGINEERING_SMALL: MockPack = small("data-engineering", {
  foundations: {
    slug: "de-foundations",
    title: "Data engineering foundations",
    topic: "Foundations",
    markdown: "Data moves from where it is made to where it is asked about.",
    overview: "Where Data engineering starts",
  },
  second: {
    slug: "de-columns",
    title: "Row or column",
    topic: "Foundations",
    markdown: "A sum of one column reads only that column when each is stored alone.",
    overview: null,
  },
  caseStudies: {
    slug: "de-case-studies",
    title: "Data engineering case studies",
    topic: "Case studies",
    markdown: "Each pipeline starts from the questions it must answer.",
    overview: "Data engineering, put to work",
  },
  cards: [
    {
      id: "de-source",
      part: "de-foundations",
      question: "Where does a pipeline start?",
      answer: "At the sources of the data.",
    },
    {
      id: "de-column",
      part: "de-columns",
      question: "What does a sum read when columns are stored alone?",
      answer: "That column only.",
    },
    {
      id: "de-row",
      part: "de-columns",
      question: "What reads one whole record fastest?",
      answer: "Storage by row.",
    },
  ],
  caseCard: {
    id: "de-case",
    part: "de-case-studies",
    question: "What does each pipeline start from?",
    answer: "The questions it must answer.",
  },
  quiz: {
    slug: "de-basics",
    title: "Data engineering basics",
    questions: [
      {
        question: "Which storage reads less for the sum of one column?",
        choices: ["Storage by column", "Storage by row"],
        answer: 0,
        why: "It reads that column and no other.",
        part: "de-columns",
      },
    ],
  },
});
