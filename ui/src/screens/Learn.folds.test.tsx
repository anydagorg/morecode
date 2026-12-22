import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, type MockDecks } from "../api/mock";
import { routes } from "../routes";

/*
 * On Learn a topic whose parts have cards or a quiz of their own folds open into them (C6), over the
 * sample pack's mock: Caching has three parts, its overview, Eviction and Invalidation, with one,
 * one and two cards.
 */

type Mock = ReturnType<typeof createMockApi>;

/** Caching is the topic worked on: 2 of its 5 cards known, 3 due. */
const STUDIED: MockDecks = new Map([["Caching", { known: 2, due: 3 }]]);
const mocked = () => createMockApi({ subjects: ["algorithms", "system-design"], cards: STUDIED });

afterEach(cleanup);

async function open(mock: Mock = mocked()) {
  const router = createMemoryRouter(routes, { initialEntries: ["/sd/learn"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByText(/ read$/, { selector: ".mc-learn-done span" });
  await waitFor(() => expect(mock.requests).toContain("GET /api/settings"));
  return router;
}

const main = () => within(screen.getByRole("main"));
const fold = (name: string, open: boolean) =>
  main().findByRole("button", { name: `${open ? "Hide" : "Show"} the parts of ${name}` });
const parts = (name: string) =>
  within(main().getByRole("list", { name: `The parts of ${name}` })).getAllByRole("link");
const read = (mock: Mock, slug: string) =>
  act(async () => {
    await mock.fetch(new Request(`http://mock/api/wiki/${slug}/read`, { method: "PUT" }));
  });
/** The sample path cut to the topic `slug`, in a group of `group`. */
async function only(mock: Mock, slug: string, group: string) {
  const path = (await (
    await mock.fetch(new Request("http://mock/api/path?subject=system-design"))
  ).json()) as Schemas["Path"];
  const topics = path.topics.filter((one) => one.slug === slug).map((one) => ({ ...one, group }));
  const cut = { ...path, topics, total: 1, done: 0, current: slug } satisfies Schemas["Path"];
  mock.on("GET /api/path", () => Response.json(cut));
}

test("the current topic is open the first time: a row per part, with its state, minutes and cards", async () => {
  const mock = mocked();
  await read(mock, "caching");
  await open(mock);
  const button = await fold("Caching", true);
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect((await fold("Requirements", false)).getAttribute("aria-expanded")).toBe("false");
  const row = button.closest(".mc-learn-row") as HTMLElement;
  expect(row.querySelector(".mc-learn-parts")?.textContent).toBe("3 parts");
  expect(row.querySelector(".mc-learn-solved")?.textContent).toBe("2 of 5 known");

  const rows = parts("Caching");
  expect(rows.map((one) => one.getAttribute("href"))).toEqual([
    "/sd/learn/caching",
    "/sd/learn/caching/cache-eviction",
    "/sd/learn/caching/cache-invalidation",
  ]);
  expect(rows[0]?.querySelector(".mc-learn-name")?.textContent).toBe("Overview");
  expect(rows.map((one) => one.querySelector("[role=img]")?.getAttribute("aria-label"))).toEqual([
    "Done",
    "Not started",
    "Not started",
  ]);
  for (const one of rows) {
    expect(one.querySelector(".mc-learn-time")?.textContent).toMatch(/^\d+ min read$/);
  }
  // Studied parts say what is known of them, as the deck's rows do.
  expect(rows[0]?.querySelector(".mc-learn-solved")?.textContent).toBe("1 of 1 known");
});

test("a part with no cards says nothing of cards, and one never studied says how many it has", async () => {
  const mock = mocked();
  const decks = (await (
    await mock.fetch(new Request("http://mock/api/decks?subject=system-design"))
  ).json()) as Schemas["DeckState"][];
  mock.on("GET /api/decks", () =>
    Response.json(
      decks.map((deck) => ({
        ...deck,
        parts: deck.parts
          .filter((part) => part.slug !== "caching")
          .map((part) => ({ ...part, known: 0, due: 0, new: part.cards })),
      })),
    ),
  );
  await open(mock);
  await fold("Caching", true);
  const counts = parts("Caching").map((one) => one.querySelector(".mc-learn-solved"));
  expect(counts.map((one) => one?.textContent)).toEqual(["", "1 card", "2 cards"]);
  expect(counts.map((one) => one?.querySelectorAll(".mc-share").length)).toEqual([0, 1, 1]);
});

test("Continue is on the next unread part while open, and on the topic when folded", async () => {
  const mock = mocked();
  await read(mock, "caching");
  await open(mock);
  const button = await fold("Caching", true);
  const row = button.closest(".mc-learn-row") as HTMLElement;
  let current = main().getByRole("link", { current: "step" });
  expect(current.getAttribute("href")).toBe("/sd/learn/caching/cache-eviction");
  expect(within(current).getByText("Continue")).toBeTruthy();
  expect(row.hasAttribute("data-current")).toBe(false);
  expect(main().getAllByText("Continue")).toHaveLength(1);

  await act(async () => fireEvent.click(button));
  current = main().getByRole("link", { current: "step" });
  expect(current.getAttribute("href")).toBe("/sd/learn/caching");
  expect(within(row).getByText("Continue")).toBeTruthy();
  expect(row.hasAttribute("data-current")).toBe(true);
  expect(main().getAllByText("Continue")).toHaveLength(1);
  expect(main().queryByRole("list", { name: "The parts of Caching" })).toBeNull();
});

test("with every part read Continue is on the open topic itself: its cards are left", async () => {
  const mock = mocked();
  for (const slug of ["caching", "cache-eviction", "cache-invalidation"]) await read(mock, slug);
  await open(mock);
  const row = (await fold("Caching", true)).closest(".mc-learn-row") as HTMLElement;
  expect(within(row).getByText("Continue")).toBeTruthy();
  expect(main().getAllByText("Continue")).toHaveLength(1);
});

test("which topics are open is a setting, kept across a restart", async () => {
  const mock = mocked();
  expect(mock.data.settings.open_topics).toBeNull();
  await open(mock);
  const caching = await fold("Caching", true);
  // Looking at it is not a choice: nothing is saved until one is opened or folded.
  expect(mock.requests).not.toContain("PATCH /api/settings");
  await act(async () => {
    fireEvent.click(main().getByRole("button", { name: "Show the parts of Requirements" }));
  });
  // The current topic, open until then, is kept with it.
  await waitFor(() =>
    expect(mock.data.settings.open_topics).toEqual([
      "system-design/caching",
      "system-design/requirements",
    ]),
  );
  await act(async () => fireEvent.click(caching));
  await waitFor(() =>
    expect(mock.data.settings.open_topics).toEqual(["system-design/requirements"]),
  );

  // A restart: another page on the same server.
  cleanup();
  await open(mock);
  await fold("Requirements", true);
  await fold("Caching", false);
  await act(async () => {
    fireEvent.click(main().getByRole("button", { name: "Hide the parts of Requirements" }));
  });
  await waitFor(() => expect(mock.data.settings.open_topics).toEqual([]));
  // Every one folded is a choice too: the current topic does not open by itself again.
  cleanup();
  await open(mock);
  await fold("Requirements", false);
  await fold("Caching", false);
});

test("a fold the server does not keep goes back as it was", async () => {
  const mock = mocked();
  await open(mock);
  const caching = await fold("Caching", true);
  mock.on("PATCH /api/settings", () =>
    Response.json({ error: { code: "internal", message: "no" } }, { status: 500 }),
  );
  await act(async () => fireEvent.click(caching));
  await fold("Caching", true);
});

test("one topic is never '1 topics', and a group of its own name has no label", async () => {
  const mock = mocked();
  await read(mock, "caching");
  await only(mock, "caching", "Caching");
  await open(mock);
  expect(main().getByText("1 topic in 3 parts. Read a part, then study its cards.")).toBeTruthy();
  expect(document.querySelector(".mc-learn-done")?.textContent).toBe("1 of 3 parts read");
  expect(document.body.textContent).not.toContain("1 topics");
  expect(main().queryAllByRole("heading", { level: 2 })).toHaveLength(0);

  // A group that says more than its topic's name keeps its label.
  cleanup();
  const other = mocked();
  await only(other, "caching", "Building blocks");
  await open(other);
  expect(main().getByRole("heading", { level: 2 }).textContent).toBe("Building blocks");
});

test("one topic that does not fold is '1 topic' too, and is counted as a topic", async () => {
  const mock = mocked();
  await only(mock, "caching", "Caching");
  mock.on("GET /api/decks", () => Response.json([]));
  mock.on("GET /api/quizzes", () => Response.json([]));
  const router = createMemoryRouter(routes, { initialEntries: ["/sd/learn"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  expect(await screen.findByText("0 of 1 topic done")).toBeTruthy();
  expect(main().getByText("1 topic. Read its lesson, then study its cards.")).toBeTruthy();
  expect(main().queryByRole("button")).toBeNull();
});
