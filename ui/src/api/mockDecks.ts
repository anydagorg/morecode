/*
 * The sample System design pack's flashcards for the mock API (`cards/<topic>.toml` of
 * `testdata/dev-packs/system-design`). Plain data with no imports, so that `mock.ts` can count them
 * where it makes the learning path.
 */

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
