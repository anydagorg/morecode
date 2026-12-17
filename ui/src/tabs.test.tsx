/*
 * What the Practice tab remembers (docs/architecture/ui.md, "Practice"): ONE place for the List and
 * the Roadmap, which is the address (the view, the set, the filters, the topic), the List's scroll
 * and the graph's, and the open problem, kept until another is opened.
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

function start(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
  render(<App api={api} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { api, router, at };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const press = (name: "Practice" | "Wiki") => click(nav().getByRole("link", { name }));
const ROADMAP = "/practice?view=roadmap";
const views = () => within(screen.getByRole("navigation", { name: "View" }));
const toView = (name: "List" | "Roadmap") => click(views().getByRole("link", { name }));
const node = (name: string) =>
  screen.getByRole("link", { name: new RegExp(`^${name}, \\d+ of \\d+ solved$`) });
const panel = () => screen.getByRole("complementary", { name: "Topic" });
const problemLinks = () => within(panel()).queryAllByRole("link", { name: /(Easy|Medium|Hard)$/ });
const graph = () => document.querySelector<HTMLElement>(".mc-graph-view") as HTMLElement;
const onRoadmap = () => screen.findByRole("heading", { level: 2 });
const onProblem = () => screen.findByRole("heading", { level: 1, hidden: true, name: /./ });
const onList = () => screen.findByRole("table");
const scroll = (element: Element, top: number, left: number) =>
  act(async () => {
    element.scrollTop = top;
    element.scrollLeft = left;
    fireEvent.scroll(element);
  });

test("Roadmap, a topic, a problem, Practice, Practice again, then Wiki and Practice: the problem comes back", async () => {
  const { at } = start(ROADMAP);
  await onRoadmap();
  await click(node("Sliding Window"));
  await click(problemLinks()[0] as Element);
  await onProblem();
  const opened = at();
  expect(opened).toMatch(/^\/practice\/[^/?]+/);
  // Practice is lit on the problem, whatever it was opened from.
  expect(nav().getByRole("link", { name: "Practice" }).getAttribute("aria-current")).toBe("page");

  // From the problem, the place as it was left: the roadmap, at its topic.
  await press("Practice");
  await onRoadmap();
  expect(at()).toBe(`${ROADMAP}&topic=Sliding+Window`);
  // On the roadmap, the topic is cleared.
  await press("Practice");
  expect(at()).toBe(ROADMAP);
  await press("Wiki");
  await press("Practice");
  await onProblem();
  expect(at()).toBe(opened);
});

test("Roadmap, a topic, a problem, Practice: the topic is selected and the graph scrolled as it was", async () => {
  const { at } = start(ROADMAP);
  await onRoadmap();
  await click(node("Sliding Window"));
  await scroll(graph(), 60, 25);
  await click(problemLinks()[0] as Element);
  await onProblem();

  await press("Practice");
  await onRoadmap();
  expect(at()).toBe(`${ROADMAP}&topic=Sliding+Window`);
  expect(node("Sliding Window").getAttribute("aria-current")).toBe("true");
  expect(graph().scrollTop).toBe(60);
  expect(graph().scrollLeft).toBe(25);
});

test("Practice, pressed on the roadmap, clears the topic, and the topic is then forgotten", async () => {
  const { at, api } = start(ROADMAP);
  await onRoadmap();
  await click(node("Sliding Window"));
  expect(practicePlace(api).search).toBe("?view=roadmap&topic=Sliding+Window");
  await press("Practice");
  expect(at()).toBe(ROADMAP);
  expect(document.querySelector(".mc-node[aria-current]")).toBeNull();
  expect(practicePlace(api).search).toBe("?view=roadmap");

  // Away and back, there is no topic to return to.
  await press("Wiki");
  await press("Practice");
  await onRoadmap();
  expect(at()).toBe(ROADMAP);
});

test("a roadmap other than the first is kept by its id, and its topic is cleared on that one", async () => {
  const { at } = start(`${ROADMAP}&roadmap=neetcode&topic=Stack`);
  await onRoadmap();
  await press("Wiki");
  await press("Practice");
  expect(at()).toBe(`${ROADMAP}&roadmap=neetcode&topic=Stack`);
  await press("Practice");
  expect(at()).toBe(`${ROADMAP}&roadmap=neetcode`);
});

test("Practice, pressed on the list with filters, clears them; with none, it stays on the list", async () => {
  const { at } = start("/practice?difficulty=medium");
  await onList();
  await click(
    await screen.findByRole("link", { name: "Longest Substring Without Repeating Characters" }),
  );
  await onProblem();
  const opened = at();
  await press("Practice");
  expect(at()).toBe("/practice?difficulty=medium");
  await onList();
  await press("Practice");
  expect(at()).toBe("/practice");
  await onList();
  await press("Practice");
  expect(at()).toBe("/practice");
  await press("Wiki");
  await press("Practice");
  expect(at()).toBe(opened);
});

test("one place for both views: the switch keeps the topic, and the tab returns to the view it was left in", async () => {
  const { at } = start("/practice?difficulty=medium");
  await onList();
  await toView("Roadmap");
  await onRoadmap();
  expect(at()).toBe("/practice?view=roadmap&difficulty=medium");
  await click(node("Sliding Window"));
  await press("Wiki");
  await press("Practice");
  await onRoadmap();
  expect(at()).toBe("/practice?view=roadmap&difficulty=medium&topic=Sliding+Window");
  await toView("List");
  await onList();
  expect(at()).toBe("/practice?difficulty=medium&topic=Sliding+Window");
  await press("Wiki");
  await press("Practice");
  await onList();
  expect(at()).toBe("/practice?difficulty=medium&topic=Sliding+Window");
});

test("an unopenable problem is forgotten, and the memories are plain data to read, write and clear", () => {
  const { api } = start(ROADMAP);
  expect(lastOpened(api)).toBeUndefined();
  const problem = { slug: "two-sum", pathname: "/practice/two-sum", search: "?set=x" };
  rememberOpened(api, problem);
  expect(lastOpened(api)).toEqual(problem);
  // What is kept can be written as JSON and read back unchanged.
  expect(JSON.parse(JSON.stringify(lastOpened(api)))).toEqual(problem);
  forgetOpened(api);
  expect(lastOpened(api)).toBeUndefined();

  const kept = {
    search: "?view=roadmap&roadmap=neetcode&topic=Stack",
    list: { key: "topic=Stack", scrollTop: 3 },
    graph: { id: "neetcode", scrollTop: 5, scrollLeft: 9 },
  };
  rememberPractice(api, kept);
  expect(practicePlace(api)).toEqual(kept);
  // A part of it changes alone.
  rememberPractice(api, { graph: { id: "neetcode", scrollTop: 6, scrollLeft: 9 } });
  expect(practicePlace(api).search).toBe(kept.search);
  forgetPractice(api);
  expect(practicePlace(api)).toEqual({
    search: "",
    list: { key: "", scrollTop: 0 },
    graph: { id: undefined, scrollTop: 0, scrollLeft: 0 },
  });
});

/*
 * A state machine: tab presses, the switch and problem opens in any order, against a model of what
 * the user expects. The app has to be where the model says after each step.
 */
type Where = "list" | "problem" | "roadmap" | "wiki";
interface Model {
  where: Where;
  /** The view of Practice's place: where the tab leads from a problem or another screen. */
  view: "list" | "roadmap";
  /** The topic of the place: selected on the roadmap, a filter of the list. */
  topic: string | undefined;
  /** The open problem's address, once one is. */
  open: string | undefined;
}
type Step =
  | "press Practice"
  | "press Wiki"
  | "switch the view"
  | "select a topic"
  | "open a problem from the roadmap"
  | "open a problem from the list";

const TOPICS = ["Sliding Window", "Arrays & Hashing", "Linked List", "Stack"];

/** What the user expects at the address, after a step, per the tables in docs/architecture/ui.md. */
function expected(model: Model, step: Step, address: string, topic: string): Model {
  switch (step) {
    case "press Practice":
      // On a screen of Practice, its own view with no topic; from a problem, the place; from
      // anywhere else, the open problem, else the place.
      if (model.where === "list" || model.where === "roadmap")
        return { ...model, topic: undefined };
      if (model.where === "problem") return { ...model, where: model.view };
      return model.open ? { ...model, where: "problem" } : { ...model, where: model.view };
    case "press Wiki":
      return { ...model, where: "wiki" };
    case "switch the view": {
      const view = model.where === "list" ? "roadmap" : "list";
      return { ...model, where: view, view };
    }
    case "select a topic":
      return { ...model, topic };
    case "open a problem from the roadmap":
    case "open a problem from the list":
      return { ...model, where: "problem", open: address };
  }
}

function enabled(model: Model, panelHasProblems: boolean): Step[] {
  const steps: Step[] = ["press Practice", "press Wiki"];
  if (model.where === "list" || model.where === "roadmap") steps.push("switch the view");
  if (model.where === "roadmap") steps.push("select a topic");
  if (model.where === "roadmap" && model.topic && panelHasProblems) {
    steps.push("open a problem from the roadmap");
  }
  // The list is filtered by the topic: Two Sum is there with none, or with its own.
  if (model.where === "list" && (!model.topic || model.topic === "Arrays & Hashing")) {
    steps.push("open a problem from the list");
  }
  return steps;
}

const settled = async (where: Where) => {
  if (where === "roadmap") await onRoadmap();
  else if (where === "problem") await onProblem();
  else if (where === "list") await onList();
  else await screen.findByRole("heading", { level: 1 });
};

const encoded = (topic: string) => new URLSearchParams({ topic }).toString();

test("state machine: tab presses, the switch and problem opens leave the app where the model says", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.tuple(fc.nat(), fc.constantFrom(...TOPICS)), { minLength: 1, maxLength: 8 }),
      async (choices) => {
        const { at } = start(ROADMAP);
        let model: Model = { where: "roadmap", view: "roadmap", topic: undefined, open: undefined };
        await settled("roadmap");
        const log: string[] = [];
        try {
          for (const [pick, topic] of choices) {
            const panelHasProblems = model.where === "roadmap" && problemLinks().length > 0;
            const options = enabled(model, panelHasProblems);
            const step = options[pick % options.length] as Step;
            log.push(step);
            let address = "";
            if (step === "press Practice") await press("Practice");
            else if (step === "press Wiki") await press("Wiki");
            else if (step === "switch the view") {
              await toView(model.where === "list" ? "Roadmap" : "List");
            } else if (step === "select a topic") await click(node(topic));
            else if (step === "open a problem from the roadmap") {
              await click(problemLinks()[0] as Element);
            } else {
              await click(await screen.findByRole("link", { name: "Two Sum" }));
            }
            model = expected(model, step, address, topic);
            await settled(model.where);
            if (step.startsWith("open")) {
              address = at();
              expect(address).toMatch(/^\/practice\/[^/?]+/);
              model = { ...model, open: address };
            }
            const query = (view: "list" | "roadmap") => {
              const parts = [
                view === "roadmap" ? "view=roadmap" : "",
                model.topic ? encoded(model.topic) : "",
              ];
              const text = parts.filter(Boolean).join("&");
              return `/practice${text ? `?${text}` : ""}`;
            };
            const place =
              model.where === "problem"
                ? model.open
                : model.where === "wiki"
                  ? "/wiki"
                  : query(model.where);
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
