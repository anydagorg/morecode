/*
 * The decks of the mock API. How far the user is in each deck of a subject's pack, and
 * today's queue with the decks that have cards due among the problems (`GET /api/reviews`'s `queue`,
 * S11); the rules are the server's (`docs/architecture/core.md`, "Flashcards" and "Reviews") as far as
 * a screen can tell them apart: a test says where a deck stands with `createMockApi({ cards })`, by
 * `deckName` (`mockPacks.ts`). And the sample pack's flashcards themselves (`cards/<topic>.toml` of
 * `testdata/dev-packs/system-design`), which `mockCards.ts` answers and `mock.ts` counts where it
 * makes the learning path.
 */
import type { Schemas } from "./client";

/** Where the user is in one deck; a deck with none was never studied. */
export interface MockDeckProgress {
  readonly known: number;
  /** Cards due: their day has come, or their last answer was wrong. */
  readonly due: number;
  /** How many days from today the earliest due card's day is: 0 or less. */
  readonly due_days?: number;
  /** When a card of it was last answered, in milliseconds since the Unix epoch. */
  readonly answered_at?: number;
}

const DAY = 86_400_000;

/** Where a card stands, as far as a deck's counts go. */
export interface CardCount {
  readonly known: boolean;
  readonly due: boolean;
  readonly new: boolean;
  readonly mastered: boolean;
}

/**
 * Where each card of a deck stands at the start, from where the deck stands (`options.cards`): its
 * first `known` cards answered right, its first `due` cards back now, and the others never answered.
 * `mockCards` seeds its answers the same way.
 */
export function seededCards(
  texts: readonly CardText[],
  progress: Pick<MockDeckProgress, "known" | "due"> | undefined,
): CardCount[] {
  const known = progress?.known ?? 0;
  const due = progress?.due ?? 0;
  return texts.map((_, index) => ({
    known: index < known,
    due: index < due,
    new: index >= Math.max(known, due),
    mastered: false,
  }));
}

/**
 * A deck's lesson parts (`DeckState.parts`), as the server gives them: each part its cards come
 * from once, in the lesson's order (`lesson`, its parts' slugs), then the others in the order of
 * their first card. A card with no part is counted in the deck only.
 */
export function mockParts(
  texts: readonly CardText[],
  counts: readonly CardCount[],
  lesson: readonly string[],
  title: (slug: string) => string | null,
): Schemas["DeckPart"][] {
  const named = [...new Set(texts.flatMap((text) => (text.part === null ? [] : [text.part])))];
  const ordered = [
    ...lesson.filter((slug) => named.includes(slug)),
    ...named.filter((slug) => !lesson.includes(slug)),
  ];
  return ordered.map((slug) => {
    const of = counts.filter((_, index) => texts[index]?.part === slug);
    return {
      slug,
      title: title(slug),
      cards: of.length,
      known: of.filter((one) => one.known).length,
      due: of.filter((one) => one.due).length,
      new: of.filter((one) => one.new).length,
      mastered: of.filter((one) => one.mastered).length,
    };
  });
}

/** A topic's deck as `GET /api/decks` gives it, from the path's topic and where the user is in it. */
export function mockDeck(
  topic: Pick<Schemas["PathItem"], "slug" | "name" | "group" | "cards" | "lesson">,
  progress: MockDeckProgress | undefined,
  today: number,
  subject: Schemas["Subject"] = "system-design",
  texts: readonly CardText[] = SYSTEM_DESIGN_DECKS.get(topic.name) ?? [],
): Schemas["DeckState"] {
  const known = Math.min(progress?.known ?? 0, topic.cards);
  const due = Math.min(progress?.due ?? 0, topic.cards);
  const days = due > 0 ? Math.min(0, progress?.due_days ?? 0) : null;
  const lesson = topic.lesson.parts;
  return {
    subject,
    topic: topic.slug,
    name: topic.name,
    group: topic.group,
    cards: topic.cards,
    known,
    due,
    new: Math.max(0, topic.cards - known - due),
    mastered: 0,
    // A card was answered when it is known or due (the mock keeps no more than that).
    answered_at: progress?.answered_at ?? (known + due > 0 ? today : null),
    due_day: days === null ? null : new Date(today + days * DAY).toISOString().slice(0, 10),
    due_days: days,
    parts: mockParts(
      texts,
      seededCards(texts, progress),
      lesson.map((part) => part.slug),
      (slug) => lesson.find((part) => part.slug === slug)?.title ?? null,
    ),
  };
}

/**
 * Today's queue: the problems due and the decks with cards due, the most overdue first, a problem
 * before a deck on the same day, each list in its own order (`reviews::Queue::due`).
 */
export function mockQueue(
  problems: readonly Schemas["Review"][],
  decks: readonly Schemas["DeckState"][],
): Schemas["QueueRow"][] {
  const byDay = [...decks]
    .filter((deck) => deck.due > 0)
    .map((deck, at) => ({ deck, at }))
    .sort((a, b) => (a.deck.due_days ?? 0) - (b.deck.due_days ?? 0) || a.at - b.at)
    .map(({ deck }) => deck);
  const rows: Schemas["QueueRow"][] = [];
  let p = 0;
  let d = 0;
  while (p < problems.length || d < byDay.length) {
    const problem = problems[p];
    const deck = byDay[d];
    if (deck && (!problem || (deck.due_days ?? 0) < (problem.days ?? 0))) {
      rows.push({ kind: "deck", ...deck });
      d += 1;
    } else if (problem) {
      rows.push({ kind: "problem", ...problem });
      p += 1;
    }
  }
  return rows;
}

export interface CardText {
  readonly id: string;
  readonly part: string | null;
  readonly question: string;
  readonly answer: string;
}

/** The sample pack's `cards/<topic>.toml`, by the topic's name. */
export const SYSTEM_DESIGN_DECKS: ReadonlyMap<string, readonly CardText[]> = new Map([
  [
    "Requirements",
    [
      {
        id: "requirements-first",
        part: "requirements",
        question: "What do you agree on before drawing anything?",
        answer:
          "What the system must do (the few things a user does with it) and how much it must take.",
      },
      {
        id: "requirements-shaping",
        part: "requirements",
        question: "Which requirements shape the design?",
        answer:
          "How fast an answer must come, how often it may be down, and whether an answer a little out of date is acceptable.",
      },
      {
        id: "seconds-a-day",
        part: "estimates",
        question: "About how many seconds are there in a day, for an estimate?",
        answer: "About **100,000**, so a million requests a day is about 10 a second.",
      },
      {
        id: "billion-a-day",
        part: "estimates",
        question: "A billion requests a day is about how many a second?",
        answer: "About **10,000** a second.",
      },
    ],
  ],
  [
    "Load balancing",
    [
      {
        id: "load-balancer",
        part: "load-balancing",
        question: "What does a load balancer do?",
        answer:
          "It takes every request and passes it to one of several servers that can answer it, so adding a server adds capacity.",
      },
      {
        id: "health-checks",
        part: "load-balancing",
        question: "How does a load balancer stop sending requests to a server that failed?",
        answer:
          "Health checks: it asks each server every few seconds, and one that does not answer gets no more requests until it does.",
      },
      {
        id: "least-connections",
        part: "balancing-strategies",
        question: "When is least connections better than round robin?",
        answer:
          "When some requests take much longer than others: it sends the next one to the server with the fewest open.",
      },
    ],
  ],
  [
    "Caching",
    [
      {
        id: "when-to-cache",
        part: "caching",
        question: "When does a cache help?",
        answer:
          "When the same things are read far more often than they change, and an answer a little out of date is acceptable.",
      },
      {
        id: "time-to-live",
        part: "cache-invalidation",
        question: "What are the two ways to keep a cached copy fresh?",
        answer:
          "Give each entry a time to live, or delete the entry whenever the original is written.",
      },
      {
        id: "write-through",
        part: "cache-invalidation",
        question: "Write through or write around: which keeps reads after a write fresh?",
        answer: "**Write through**: it updates the cache and the database together.",
      },
      {
        id: "lru",
        part: "cache-eviction",
        question: "What does a least recently used cache evict?",
        answer: "The entry read longest ago.",
      },
      {
        id: "cache-room",
        part: null,
        question: "Why must a cache evict at all?",
        answer:
          "It has less room than the database, so something must go when a new entry comes in.",
      },
    ],
  ],
  [
    "Partitioning data",
    [
      {
        id: "shard-key",
        part: "partitioning",
        question: "What makes a good shard key?",
        answer: "It spreads the rows evenly and keeps what is read together on one shard.",
      },
      {
        id: "follower-reads",
        part: "replication",
        question: "Why may a read from a follower be out of date?",
        answer: "Writes go to the leader, which passes them on; a follower may be a little behind.",
      },
      {
        id: "consistent-hashing",
        part: "consistent-hashing",
        question: "With consistent hashing, which keys move when a shard is added?",
        answer: "Only the keys between the new shard and the one before it on the ring.",
      },
      {
        id: "virtual-nodes",
        part: "consistent-hashing",
        question: "What are virtual nodes for?",
        answer:
          "Many places on the ring for each shard, so keys spread evenly and a shard that leaves hands its keys to many others.",
      },
      {
        id: "many-partitions",
        part: "rebalancing",
        question: "How do many small partitions make rebalancing simple?",
        answer:
          "Whole partitions move between machines: nothing is split again, and a move is a copy of a few files.",
      },
    ],
  ],
]);
