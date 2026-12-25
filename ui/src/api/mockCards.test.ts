import { describe, expect, it } from "vitest";
import type { Schemas } from "./client";
import { createMockApi } from "./mock";

const SD = ["algorithms", "system-design"] as const;

function client() {
  const { fetch } = createMockApi({ subjects: SD });
  const send = async <T>(method: string, path: string, body?: unknown) => {
    const response = await fetch(
      new Request(`http://mock${path}`, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { status: response.status, body: (await response.json()) as T };
  };
  return {
    get: <T>(path: string) => send<T>("GET", path),
    post: <T>(path: string, body: unknown) => send<T>("POST", path, body),
  };
}

describe("the mock's decks", () => {
  it("list a deck per topic, new and not due", async () => {
    const { get } = client();
    const { body: decks } = await get<Schemas["DeckState"][]>("/api/decks");
    expect(decks.map((deck) => [deck.topic, deck.cards, deck.new, deck.due])).toEqual([
      ["requirements", 4, 4, 0],
      ["load-balancing", 3, 3, 0],
      ["caching", 5, 5, 0],
      ["partitioning-data", 5, 5, 0],
    ]);
    expect((await get<unknown[]>("/api/decks?due=true")).body).toEqual([]);
  });

  it("refuse a session of the due cards when none is due, and have every card on request", async () => {
    const { post } = client();
    const path = "/api/decks/system-design/caching/sessions";
    const refused = await post<{ code: string }>(path, {});
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ code: "nothing_due" });
    const all = await post<Schemas["CardSession"]>(path, { every_card: true });
    expect(all.status).toBe(201);
    expect(all.body).toMatchObject({ every_card: true, over: false, right: 0, wrong: 0 });
    expect(all.body.left).toHaveLength(5);
    expect(all.body.next).toBe(all.body.left[0]);
  });

  it("bring a wrong card back after the others, until it is right, and then end", async () => {
    const { post, get } = client();
    const started = await post<Schemas["CardSession"]>(
      "/api/decks/system-design/load-balancing/sessions",
      { every_card: true },
    );
    const [first, second, third] = started.body.left;
    const id = started.body.id;
    const answer = (card: string | undefined, right: boolean) =>
      post<Schemas["CardAnswered"]>(`/api/card-sessions/${id}/answers`, { card, right });

    const wrong = await answer(first, false);
    expect(wrong.body.session.left).toEqual([second, third, first]);
    expect(wrong.body.card).toMatchObject({ state: "due", known: false, step: null });
    expect(wrong.body.session).toMatchObject({ right: 0, wrong: 1, over: false });

    await answer(second, true);
    const afterThird = await answer(third, true);
    expect(afterThird.body.session.next).toBe(first);
    expect(afterThird.body.session.deck).toMatchObject({ known: 2, due: 1 });

    const done = await answer(first, true);
    expect(done.body.session).toMatchObject({ right: 3, wrong: 1, over: true, next: null });
    expect(done.body.card).toMatchObject({ state: "coming", known: true, step: 0, days: 1 });
    // A card the session no longer has left, and a session that is over, take no answer.
    expect((await answer(first, true)).status).toBe(422);
    expect((await get<Schemas["CardSession"]>(`/api/card-sessions/${id}`)).body.over).toBe(true);
    // The deck as it stands: all three known, none due.
    const deck = (await get<Schemas["Deck"]>("/api/decks/system-design/load-balancing")).body.deck;
    expect(deck).toMatchObject({ known: 3, due: 0, new: 0 });
  });

  it("say what a right answer gives: day 1, then the next steps", async () => {
    const { post } = client();
    const started = await post<Schemas["CardSession"]>(
      "/api/decks/system-design/requirements/sessions",
      { every_card: true },
    );
    const [first] = started.body.cards;
    expect(first?.if_right).toEqual({ kind: "days", days: 1 });
  });
});

describe("the mock's packs of the same topics", () => {
  const THREE = ["algorithms", "system-design", "data-engineering"] as const;

  it("keep each subject's deck of a topic apart, and take the deck's name for the settings", async () => {
    const { fetch } = createMockApi({ subjects: THREE, sameTopics: true });
    const send = async <T>(path: string, method = "GET", body?: unknown) => {
      const response = await fetch(
        new Request(`http://mock${path}`, {
          method,
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
      return { status: response.status, body: (await response.json()) as T };
    };
    const { body: decks } = await send<Schemas["DeckState"][]>("/api/decks");
    expect(decks.map((deck) => [deck.subject, deck.topic, deck.cards])).toEqual([
      ["system-design", "foundations", 2],
      ["system-design", "case-studies", 1],
      ["data-engineering", "foundations", 3],
      ["data-engineering", "case-studies", 1],
    ]);
    const saved = await send("/api/settings", "PATCH", {
      open_decks: ["data-engineering/foundations"],
      open_topics: ["data-engineering/case-studies"],
    });
    expect(saved.status).toBe(200);
  });
});
