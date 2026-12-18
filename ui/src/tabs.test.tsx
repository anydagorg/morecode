/*
 * What Problems in the sidebar remembers (docs/architecture/ui.md, "Problems"): the list's place,
 * which is the address (the set, the filters, the topic) and its scroll, and the open problem, kept
 * until another is opened. On the list it goes up a level at a time; on a problem its bar's
 * "‹ Problems" goes up to where the problem was opened from.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "./App";
import { createApi } from "./api/client";
import { createMockApi } from "./api/mock";
import { routes } from "./routes";
import { forgetPractice, practicePlace, rememberPractice } from "./screens/practice/place";
import { forgetOpened, lastOpened, rememberOpened } from "./screens/problems/lastOpened";

function start(path: string, mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { api, router, at, mock };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const press = (name: "Problems" | "Learn") => click(nav().getByRole("link", { name }));
const onProblem = () => screen.findByRole("heading", { level: 1, hidden: true, name: /./ });
const onList = () => screen.findByRole("table");
const LONGEST = "Longest Substring Without Repeating Characters";
const tab = () => nav().getByRole("link", { name: "Problems" });
const tooltip = () => tab().getAttribute("title");
const openRows = () => screen.getAllByRole("row").filter((row) => within(row).queryByText("Open"));
const pickTopic = (topic: string) =>
  act(async () =>
    fireEvent.change(screen.getByRole("combobox", { name: "Topic" }), {
      target: { value: topic },
    }),
  );

test("a set at a topic, a problem: Problems goes up a level at a time, and the problem stays in reach", async () => {
  const { at } = start("/problems?set=blind-75&topic=Sliding+Window");
  await onList();
  await click(await screen.findByRole("link", { name: LONGEST }));
  await onProblem();
  const opened = at();
  expect(opened).toBe("/problems/longest-substring?set=blind-75");
  expect(tooltip()).toBe("Up to Sliding Window");

  // The place it was opened from, at its topic, with the problem marked Open.
  await press("Problems");
  await onList();
  expect(at()).toBe("/problems?set=blind-75&topic=Sliding+Window");
  expect(openRows()).toHaveLength(1);
  await waitFor(() => expect(tooltip()).toBe("Up to Blind 75"));
  expect(tab().getAttribute("aria-current")).toBe("page");

  // The topic goes: the whole set.
  await press("Problems");
  expect(at()).toBe("/problems?set=blind-75");
  expect(tooltip()).toBe("Problems");

  // The bare set: nothing to go up from.
  await press("Problems");
  expect(at()).toBe("/problems?set=blind-75");
});

test("after going up from the problem, Learn then Problems leads to the place, the problem marked Open", async () => {
  const { at } = start("/problems?set=blind-75");
  await onList();
  await click(await screen.findByRole("link", { name: LONGEST }));
  await onProblem();
  await press("Problems");
  await onList();
  await press("Learn");
  expect(at()).toBe("/learn");
  await waitFor(() => expect(tooltip()).toBe("Problems"));
  await press("Problems");
  await onList();
  expect(at()).toBe("/problems?set=blind-75");
  expect(openRows()).toHaveLength(1);
});

test("from another screen, Problems leads back to the open problem, and says so", async () => {
  const { at, router } = start("/problems?set=blind-75");
  await onList();
  await click(await screen.findByRole("link", { name: LONGEST }));
  await onProblem();
  const opened = at();
  await act(() => router.navigate("/learn"));
  await waitFor(() => expect(tooltip()).toBe(`Back to ${LONGEST}`));
  expect(tab().getAttribute("aria-current")).toBeNull();
  await press("Problems");
  await onProblem();
  expect(at()).toBe(opened);
});

test("the list marks the open problem on its row, and opening another moves the mark", async () => {
  start("/problems?set=blind-75");
  await onList();
  await click(await screen.findByRole("link", { name: LONGEST }));
  await onProblem();
  await press("Problems");
  await onList();
  expect(openRows()).toHaveLength(1);
  expect(within(openRows()[0] as HTMLElement).getByRole("link").textContent).toBe(LONGEST);
  await click(await screen.findByRole("link", { name: "Two Sum" }));
  await onProblem();
  await press("Problems");
  await onList();
  expect(openRows()).toHaveLength(1);
  expect(within(openRows()[0] as HTMLElement).getByRole("link", { name: "Two Sum" })).toBeTruthy();
});

test("a problem opened from a wiki page goes up to the list's place at its topic, marked Open", async () => {
  const mock = createMockApi();
  mock.data.sets.push({
    id: "other",
    pack: "starter",
    title: "Other",
    description: "",
    sections: [{ title: null, problems: ["two-sum", "longest-substring"] }],
  });
  const { at, router } = start("/problems?set=blind-75", mock);
  await onList();
  await act(() => router.navigate("/problems/longest-substring?from=wiki&page=sliding-window"));
  await onProblem();
  await waitFor(() => expect(tooltip()).toBe("Up to Sliding Window"));
  await press("Problems");
  await onList();
  // The set holds it, so the set stays.
  expect(at()).toBe("/problems?set=blind-75&topic=Sliding+Window");
  expect(openRows()).toHaveLength(1);

  // A set that does not hold it: its topic among all problems.
  await act(() => router.navigate("/problems?set=other"));
  await onList();
  await act(() => router.navigate("/problems/merge-k-sorted-lists?from=wiki&page=sliding-window"));
  await onProblem();
  await waitFor(() => expect(tooltip()).toBe("Up to Linked List"));
  await press("Problems");
  await onList();
  expect(at()).toBe("/problems?topic=Linked+List");
});

test("a problem opened from a roadmap topic by an older version goes up to the list at that topic", async () => {
  const { at } = start(
    "/problems/longest-substring?from=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
  await onProblem();
  await waitFor(() => expect(tooltip()).toBe("Up to Sliding Window"));
  await press("Problems");
  await onList();
  expect(at()).toBe("/problems?topic=Sliding+Window");
});

test("on the list with a search, Problems clears it, and on the bare set it does nothing", async () => {
  const { at } = start("/problems?set=blind-75&text=long");
  await onList();
  await waitFor(() => expect(tooltip()).toBe("Up to Blind 75"));
  await press("Problems");
  expect(at()).toBe("/problems?set=blind-75");
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
  await press("Problems");
  expect(at()).toBe("/problems?set=blind-75");
});

test("Problems, pressed on the list with filters, clears them; with none, it stays on the list", async () => {
  const { at } = start("/problems?difficulty=medium");
  await onList();
  await click(await screen.findByRole("link", { name: LONGEST }));
  await onProblem();
  await press("Problems");
  expect(at()).toBe("/problems?difficulty=medium");
  await onList();
  await press("Problems");
  expect(at()).toBe("/problems");
  await onList();
  await press("Problems");
  expect(at()).toBe("/problems");
  // Gone up from the problem, the sidebar leads to the place; the problem is marked Open there.
  await press("Learn");
  await press("Problems");
  await onList();
  expect(at()).toBe("/problems");
  expect(screen.getAllByText("Open")).toHaveLength(1);
});

test("an unopenable problem is forgotten, and the memories are plain data to read, write and clear", () => {
  const { api } = start("/problems");
  expect(lastOpened(api)).toBeUndefined();
  const problem = { slug: "two-sum", pathname: "/problems/two-sum", search: "?set=x" };
  rememberOpened(api, problem);
  expect(lastOpened(api)).toEqual(problem);
  // What is kept can be written as JSON and read back unchanged.
  expect(JSON.parse(JSON.stringify(lastOpened(api)))).toEqual(problem);
  forgetOpened(api);
  expect(lastOpened(api)).toBeUndefined();

  const kept = { search: "?topic=Stack", list: { key: "topic=Stack", scrollTop: 3 } };
  rememberPractice(api, kept);
  expect(practicePlace(api)).toEqual(kept);
  // A part of it changes alone.
  rememberPractice(api, { list: { key: "topic=Stack", scrollTop: 6 } });
  expect(practicePlace(api).search).toBe(kept.search);
  forgetPractice(api);
  expect(practicePlace(api)).toEqual({ search: "", list: { key: "", scrollTop: 0 } });
});

/*
 * A state machine: presses of Problems and Learn, topics picked and problems opened in any order,
 * against a model of what the user expects. The app has to be where the model says after each step.
 */
type Where = "list" | "problem" | "learn";
interface Model {
  where: Where;
  /** The topic of the place: a filter of the list. */
  topic: string | undefined;
  /** The open problem's address, once one is. */
  open: string | undefined;
  /** Another screen's Problems leads to the open problem; not once the reader went up from it. */
  resume: boolean;
}
type Step = "press Problems" | "press Learn" | "pick a topic" | "open a problem";

const TOPICS = ["Sliding Window", "Arrays & Hashing", "Linked List"];

/** What the user expects after a step, per the tables in docs/architecture/ui.md. */
function expected(model: Model, step: Step, topic: string): Model {
  switch (step) {
    case "press Problems":
      // On the list, the topic goes; from a problem, the place; from anywhere else, the open
      // problem, else the place.
      if (model.where === "list") return { ...model, topic: undefined };
      if (model.where === "problem") return { ...model, where: "list", resume: false };
      return model.open && model.resume
        ? { ...model, where: "problem" }
        : { ...model, where: "list" };
    case "press Learn":
      return { ...model, where: "learn" };
    case "pick a topic":
      return { ...model, topic };
    case "open a problem":
      return { ...model, where: "problem", resume: true };
  }
}

function enabled(model: Model): Step[] {
  const steps: Step[] = ["press Problems"];
  // A problem has its own bar, with no Learn in it.
  if (model.where !== "problem") steps.push("press Learn");
  if (model.where === "list") steps.push("pick a topic");
  // The list is filtered by the topic: Two Sum is there with none, or with its own.
  if (model.where === "list" && (!model.topic || model.topic === "Arrays & Hashing")) {
    steps.push("open a problem");
  }
  return steps;
}

const settled = async (where: Where) => {
  if (where === "problem") await onProblem();
  else if (where === "list") await onList();
  else await screen.findByRole("heading", { level: 1 });
};

const encoded = (topic: string) => new URLSearchParams({ topic }).toString();

test("state machine: presses, topics and problem opens leave the app where the model says", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.tuple(fc.nat(), fc.constantFrom(...TOPICS)), { minLength: 1, maxLength: 8 }),
      async (choices) => {
        const { at } = start("/problems");
        let model: Model = { where: "list", topic: undefined, open: undefined, resume: false };
        await settled("list");
        const log: string[] = [];
        try {
          for (const [pick, topic] of choices) {
            const options = enabled(model);
            const step = options[pick % options.length] as Step;
            log.push(step);
            if (step === "press Problems") await press("Problems");
            else if (step === "press Learn") await press("Learn");
            else if (step === "pick a topic") await pickTopic(topic);
            else await click(await screen.findByRole("link", { name: "Two Sum" }));
            model = expected(model, step, topic);
            await settled(model.where);
            if (step === "open a problem") {
              await waitFor(() => expect(at()).toMatch(/^\/problems\/[^/?]+/));
              model = { ...model, open: at() };
            }
            const list = `/problems${model.topic ? `?${encoded(model.topic)}` : ""}`;
            const place =
              model.where === "problem" ? model.open : model.where === "learn" ? "/learn" : list;
            await waitFor(() => expect(at(), log.join(" > ")).toBe(place));
          }
        } finally {
          cleanup();
        }
      },
    ),
    { numRuns: 12 },
  );
}, 120_000);
