import { act, cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";

/*
 * Learn's Continue (B14): the current topic, the one in progress worked on last, has a Continue pill
 * after its name, on exactly one row, and none when there is no current topic. The mock's path
 * follows the server's rule (`learningPath` in `api/mock.ts`): Two Sum (Arrays & Hashing) is solved
 * and Longest Substring (Sliding Window) attempted, neither with a time, so the first is current.
 */

type Mock = ReturnType<typeof createMockApi>;

async function open(mock: Mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: ["/learn"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  // The heading is there while the path loads too: the count is there once it has.
  await screen.findByText(/ topics done$/);
}

const main = () => within(screen.getByRole("main"));
/** The rows that have the pill, by their topic's name. */
const continued = () =>
  main()
    .getAllByRole("link")
    .filter((link) => link.querySelector(".mc-action-pill"))
    .map((link) => link.querySelector(".mc-learn-name")?.lastChild?.textContent);

/** Marks the wiki page `slug` read through the mock, as the lesson's Read button does. */
const read = (mock: Mock, slug: string) =>
  act(async () => {
    await mock.fetch(new Request(`http://mock/api/wiki/${slug}/read`, { method: "PUT" }));
  });

test("the current topic's row has Continue after its name, and only that row", async () => {
  await open();
  expect(continued()).toEqual(["Arrays & Hashing"]);
  const row = main().getByRole("link", { current: "step" });
  const pill = row.querySelector(".mc-action-pill");
  expect(pill?.textContent).toBe("Continue");
  // Right after the name, so that the row's name says it too.
  expect(row.querySelector(".mc-learn-name")?.nextElementSibling).toBe(pill);
  expect(main().getAllByText("Continue")).toHaveLength(1);
});

test("the topic worked on last is current, wherever it is on the path", async () => {
  const mock = createMockApi();
  // A part of Sliding Window read: worked on after Arrays & Hashing, though it comes later.
  const path = (await (
    await mock.fetch(new Request("http://mock/api/path"))
  ).json()) as Schemas["Path"];
  const sliding = path.topics.find((topic) => topic.slug === "sliding-window");
  const part = sliding?.lesson.parts[0]?.slug;
  if (!part) throw new Error("Sliding Window has no lesson");
  await read(mock, part);
  await open(mock);
  expect(continued()).toEqual(["Sliding Window"]);

  // A draft of an Arrays & Hashing problem saved afterwards moves it back.
  cleanup();
  const arrays = path.topics.find((topic) => topic.slug === "arrays-and-hashing");
  const problem = arrays?.problems.find((one) => one.status !== "solved") ?? arrays?.problems[0];
  if (!problem) throw new Error("Arrays & Hashing has no problem");
  await act(async () => {
    await mock.fetch(
      new Request(`http://mock/api/drafts/${problem.slug}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: "x = 1\n" } satisfies Schemas["NewDraft"]),
      }),
    );
  });
  await open(mock);
  expect(continued()).toEqual(["Arrays & Hashing"]);
});

test("with no current topic no row has Continue", async () => {
  const mock = createMockApi();
  const path = (await (
    await mock.fetch(new Request("http://mock/api/path"))
  ).json()) as Schemas["Path"];
  mock.on("GET /api/path", () =>
    Response.json({ ...path, current: null } satisfies Schemas["Path"]),
  );
  await open(mock);
  expect(continued()).toEqual([]);
  expect(main().queryAllByRole("link", { current: "step" })).toHaveLength(0);
});
