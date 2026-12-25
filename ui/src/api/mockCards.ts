/*
 * The decks of the mock (the routes under `GET /api/decks`, `/api/card-sessions`): a deck's
 * sessions and a subject's (every due card of it, deck by deck in its path's order), the cards of
 * the mock's packs (`mockPacks.ts`), answered by the rules of `docs/architecture/core.md`,
 * "Cards" (`cards/rule.rs`) as far as a screen can tell them apart: right answers go back on day 1,
 * 3, 7 and 30 and then master the card, a wrong one is due now and starts its days again, and a
 * session has left the cards it never answered, then those whose last answer in it was wrong. Answers
 * last as long as the mock.
 */
import type { Schemas } from "./client";
import { json, type MockHandler, refuse } from "./mock";
import { type CardText, mockParts } from "./mockDecks";
import { deckName, type MockPacks, SUBJECT_NAMES } from "./mockPacks";
import { TODAY } from "./mockReviews";

type Card = Schemas["Card"];
type Session = Schemas["CardSession"];
type Deck = Schemas["DeckState"];
type Subject = Schemas["Subject"];

const DAY = 86_400_000;
/** The days a right answer waits at each step: day 1, 3, 7 and 30. */
const STEPS = [1, 3, 7, 30];

const onDay = (days: number) => new Date(TODAY + days * DAY).toISOString().slice(0, 10);

/** What the mock keeps of a card: its answers, from which everything else is worked out. */
interface Standing {
  /** The step its last right answer put it on, 0 to 3; null when new, wrong last or mastered. */
  step: number | null;
  /** The day it comes back, counted from today (negative when late). */
  due: number;
  mastered: boolean;
  known: boolean;
  answers: number;
  answeredAt: number | null;
}

const NEW: Standing = {
  step: null,
  due: 0,
  mastered: false,
  known: false,
  answers: 0,
  answeredAt: null,
};

/** The rule of the table in `core.md`, "When a card comes back", for an answer given today. */
function answered(before: Standing, right: boolean, at: number): Standing {
  const base = { answers: before.answers + 1, answeredAt: at };
  if (!right) return { ...base, step: null, due: 0, mastered: false, known: false };
  // A mastered card does not come back, and stays mastered.
  if (before.mastered) return { ...before, ...base };
  // A new card, or one wrong last, starts on day 1; late or on time, the next step; early, the same.
  const step =
    before.answers === 0 || (!before.known && !before.mastered)
      ? 0
      : before.due <= 0
        ? before.step === null
          ? 0
          : before.step + 1
        : (before.step ?? 0);
  if (step > 3) return { ...base, step: null, due: 0, mastered: true, known: true };
  return { ...base, step, due: STEPS[step] ?? 1, mastered: false, known: true };
}

interface MockSession {
  readonly id: number;
  readonly subject: Schemas["Subject"];
  /** The deck's topic; null for a session of every due card of the section. */
  readonly topic: string | null;
  /** The lesson part of the deck its cards come from; null for a whole deck or section. */
  readonly part: string | null;
  readonly every: boolean;
  readonly startedAt: number;
  readonly cards: readonly string[];
  /** The answers given in it, in order. */
  readonly given: { card: string; right: boolean }[];
}

export interface PathTopic {
  readonly slug: string;
  readonly name: string;
  readonly group: string | null;
  /** Its lesson, whose parts' order a deck's parts follow. */
  readonly lesson?: { readonly parts: readonly { readonly slug: string }[] };
}

/**
 * The deck routes, over the path of each subject's topics and the wiki's page titles; `now` stamps
 * an answer. Nothing is answered at first unless `seed` says where the decks stand (by `deckName`),
 * so no deck is due, as a new install has it.
 */
export function mockCards(
  now: () => number,
  topics: (subject: Subject) => readonly PathTopic[],
  pageTitle: (slug: string) => string | null,
  subjects: readonly Subject[],
  packs: MockPacks,
  seed: ReadonlyMap<string, { known: number; due: number }> = new Map(),
): [string, MockHandler][] {
  const standing = new Map<string, Standing>();
  // Where the decks stand at the start (`options.cards`): the first cards of a deck answered right,
  // and the first of them, or more when more are due, back now.
  for (const [subject, pack] of Object.entries(packs)) {
    for (const [name, texts] of pack.decks) {
      const { known, due } = seed.get(deckName(subject as Subject, name)) ?? { known: 0, due: 0 };
      texts.forEach((text, index) => {
        if (index >= Math.max(known, due)) return;
        const right = index < known;
        standing.set(text.id, {
          step: right ? 0 : null,
          due: index < due ? 0 : 1,
          mastered: false,
          known: right,
          answers: 1,
          answeredAt: now(),
        });
      });
    }
  }
  const sessions = new Map<number, MockSession>();
  let next = 1;

  const at = (id: string) => standing.get(id) ?? NEW;
  const cardsOf = (subject: Subject, topic: PathTopic): readonly CardText[] =>
    packs[subject]?.decks.get(topic.name) ?? [];
  /** The topic's deck of an installed subject, or the server's refusal of the address. */
  const find = (subject: string, slug: string) => {
    const taught = subjects.find((one) => one === subject);
    if (taught === undefined) {
      return refuse(404, "unknown_subject", `no installed pack teaches \`${subject}\``);
    }
    const topic = packs[taught] && topics(taught).find((one) => one.slug === slug);
    if (!topic) {
      return refuse(404, "unknown_deck", `there is no deck for \`${slug}\` in \`${subject}\``);
    }
    return { subject: taught, topic };
  };

  const standingOf = (one: Standing): Schemas["CardStanding"] =>
    one.answers === 0
      ? "new"
      : one.mastered
        ? "mastered"
        : !one.known || one.due <= 0
          ? "due"
          : "coming";
  const ifRight = (one: Standing): Schemas["IfRight"] => {
    // Answered today: a new or wrong card, on day 1; on or after its day, the next step.
    if (one.answers === 0 || !one.known) return { kind: "days", days: 1 };
    if (one.mastered) return { kind: "mastered" };
    if (one.due > 0) return { kind: "days", days: STEPS[one.step ?? 0] ?? 1 };
    const step = (one.step ?? -1) + 1;
    return step > 3 ? { kind: "mastered" } : { kind: "days", days: STEPS[step] ?? 1 };
  };
  const card = (text: CardText, topic: PathTopic, subject: Subject): Card => {
    const one = at(text.id);
    const state = standingOf(one);
    const comes = state === "coming" || state === "due";
    return {
      id: text.id,
      pack: packs[subject]?.pack ?? subject,
      topic: topic.slug,
      topic_name: topic.name,
      question: text.question,
      answer: text.answer,
      part: text.part === null ? null : { slug: text.part, title: pageTitle(text.part) },
      state,
      known: one.known,
      day: comes ? onDay(one.due) : null,
      days: comes ? one.due : null,
      step: one.step,
      if_right: ifRight(one),
      answered_at: one.answeredAt,
      answers: one.answers,
    };
  };
  const deckState = (subject: Subject, topic: PathTopic): Deck => {
    const own = cardsOf(subject, topic).map((text) => ({ text, one: at(text.id) }));
    const stamps = own.flatMap(({ one }) => (one.answeredAt === null ? [] : [one.answeredAt]));
    // The day of the deck's most overdue card: today or before, and none when no card is due.
    const late = own.flatMap(({ one }) =>
      standingOf(one) === "due" ? [Math.min(0, one.due)] : [],
    );
    const days = late.length > 0 ? Math.min(...late) : null;
    const counts = own.map(({ one }) => ({
      known: one.known,
      due: standingOf(one) === "due",
      new: one.answers === 0,
      mastered: one.mastered,
    }));
    return {
      subject,
      topic: topic.slug,
      name: topic.name,
      group: topic.group,
      cards: own.length,
      known: own.filter(({ one }) => one.known).length,
      due: own.filter(({ one }) => standingOf(one) === "due").length,
      new: own.filter(({ one }) => one.answers === 0).length,
      mastered: own.filter(({ one }) => one.mastered).length,
      answered_at: stamps.length > 0 ? Math.max(...stamps) : null,
      due_day: days === null ? null : onDay(days),
      due_days: days,
      parts: mockParts(
        cardsOf(subject, topic),
        counts,
        (topic.lesson?.parts ?? []).map((part) => part.slug),
        pageTitle,
      ),
    };
  };

  /** What a session has left: the cards never answered in it, then those whose last answer was wrong. */
  const left = (session: MockSession): string[] => {
    const last = new Map<string, { right: boolean; order: number }>();
    session.given.forEach(({ card: id, right }, order) => {
      last.set(id, { right, order });
    });
    const fresh = session.cards.filter((id) => !last.has(id));
    const wrong = [...last.entries()]
      .filter(([, answer]) => !answer.right)
      .sort((a, b) => a[1].order - b[1].order)
      .map(([id]) => id);
    return [...fresh, ...wrong];
  };
  /** The topics with a deck in a subject's path. */
  const deckTopics = (subject: Subject): PathTopic[] =>
    packs[subject] ? topics(subject).filter((topic) => cardsOf(subject, topic).length > 0) : [];
  /** The decks a session's cards come from: its own, or every deck of the subject. */
  const decksOf = (session: MockSession): PathTopic[] =>
    session.topic === null
      ? deckTopics(session.subject)
      : topics(session.subject).filter((topic) => topic.slug === session.topic);
  /** A card of the session's decks, with its deck. */
  const textOf = (session: MockSession, id: string) => {
    for (const topic of decksOf(session)) {
      const text = cardsOf(session.subject, topic).find((one) => one.id === id);
      if (text) return { text, topic };
    }
    return undefined;
  };
  const sessionBody = (session: MockSession): Session => {
    const ids = left(session);
    const done = new Set(session.cards);
    for (const id of ids) done.delete(id);
    const decks = decksOf(session).map((topic) => deckState(session.subject, topic));
    const part =
      session.part === null
        ? null
        : (decks[0]?.parts.find((one) => one.slug === session.part) ?? {
            slug: session.part,
            title: pageTitle(session.part),
            cards: 0,
            known: 0,
            due: 0,
            new: 0,
            mastered: 0,
          });
    return {
      id: session.id,
      subject: session.subject,
      deck: session.topic === null ? null : (decks[0] ?? null),
      part,
      due: part?.due ?? decks.reduce((sum, deck) => sum + deck.due, 0),
      every_card: session.every,
      started_at: session.startedAt,
      cards: session.cards.flatMap((id) => {
        const found = textOf(session, id);
        return found ? [card(found.text, found.topic, session.subject)] : [];
      }),
      left: ids,
      next: ids[0] ?? null,
      right: done.size,
      wrong: session.given.filter((answer) => !answer.right).length,
      over: ids.length === 0,
    };
  };
  return [
    [
      "GET /api/decks/{subject}/{topic}",
      (_request, { subject = "", topic = "" }) => {
        const found = find(subject, topic);
        if (found instanceof Response) return found;
        return json({
          deck: deckState(found.subject, found.topic),
          cards: cardsOf(found.subject, found.topic).map((text) =>
            card(text, found.topic, found.subject),
          ),
        } satisfies Schemas["Deck"]);
      },
    ],
    [
      "POST /api/decks/{subject}/{topic}/sessions",
      async (request, { subject = "", topic = "" }) => {
        const found = find(subject, topic);
        if (found instanceof Response) return found;
        const body = (await request.json().catch(() => null)) as Schemas["NewCardSession"] | null;
        const every = body?.every_card === true;
        const part = body?.part ?? null;
        const texts = cardsOf(found.subject, found.topic);
        if (part !== null && !texts.some((text) => text.part === part)) {
          return refuse(
            404,
            "unknown_part",
            `no card of \`${topic}\` comes from the part \`${part}\``,
          );
        }
        const wanted = texts
          .filter((text) => part === null || text.part === part)
          .filter((text) => every || standingOf(at(text.id)) === "due");
        if (wanted.length === 0) {
          return refuse(
            422,
            "nothing_due",
            part === null
              ? `no card of \`${topic}\` is due`
              : `no card of the part \`${part}\` of \`${topic}\` is due`,
          );
        }
        const session: MockSession = {
          id: next,
          subject: found.subject,
          topic: found.topic.slug,
          part,
          every,
          startedAt: now(),
          cards: wanted.map((text) => text.id),
          given: [],
        };
        next += 1;
        sessions.set(session.id, session);
        return json(sessionBody(session), 201);
      },
    ],
    [
      "POST /api/card-sessions",
      async (request) => {
        const body = (await request.json().catch(() => null)) as Schemas["NewDueSession"] | null;
        const subject = body?.subject;
        if (subject === undefined || !Object.hasOwn(SUBJECT_NAMES, subject)) {
          return refuse(422, "invalid_body", "the body must name a `subject`");
        }
        if (!subjects.includes(subject)) {
          return refuse(404, "unknown_subject", `no installed pack teaches \`${subject}\``);
        }
        // Deck by deck in the path's order, each deck's cards in its order.
        const wanted = deckTopics(subject).flatMap((topic) =>
          cardsOf(subject, topic).filter((text) => standingOf(at(text.id)) === "due"),
        );
        if (wanted.length === 0) {
          return refuse(422, "nothing_due", `no card of ${SUBJECT_NAMES[subject]} is due`);
        }
        const session: MockSession = {
          id: next,
          subject,
          topic: null,
          part: null,
          every: false,
          startedAt: now(),
          cards: wanted.map((text) => text.id),
          given: [],
        };
        next += 1;
        sessions.set(session.id, session);
        return json(sessionBody(session), 201);
      },
    ],
    [
      "GET /api/card-sessions/{id}",
      (_request, { id = "" }) => {
        const session = sessions.get(Number(id));
        if (!session) return refuse(404, "unknown_session", `there is no card session ${id}`);
        return json(sessionBody(session));
      },
    ],
    [
      "POST /api/card-sessions/{id}/answers",
      async (request, { id = "" }) => {
        const session = sessions.get(Number(id));
        if (!session) return refuse(404, "unknown_session", `there is no card session ${id}`);
        const { card: cardId, right } = (await request.json()) as Schemas["CardAnswer"];
        const pending = left(session);
        if (pending.length === 0) {
          return refuse(422, "session_over", `card session ${id} is over: it has no card left`);
        }
        if (!pending.includes(cardId)) {
          return refuse(
            422,
            "card_not_left",
            `card session ${id} has not \`${cardId}\` left; it has ${pending.join(", ")}`,
          );
        }
        standing.set(cardId, answered(at(cardId), right, now()));
        session.given.push({ card: cardId, right });
        const found = textOf(session, cardId);
        if (!found) return refuse(404, "unknown_deck", `\`${cardId}\` is in no deck`);
        return json({
          card: card(found.text, found.topic, session.subject),
          session: sessionBody(session),
        } satisfies Schemas["CardAnswered"]);
      },
    ],
  ];
}
