/*
 * What the Problems and Roadmap tabs remember (docs/architecture/ui.md, "Problems" and "Roadmap"):
 * the open problem, kept until another is opened, and the roadmap's topic with the graph's scroll.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "./App";
import { createApi } from "./api/client";
import { createMockApi } from "./api/mock";
import { routes } from "./routes";
import { forgetOpened, lastOpened, rememberOpened } from "./screens/problems/lastOpened";
import { forgetList } from "./screens/problems/listView";
import { forgetRoadmap, rememberRoadmap, roadmapPlace } from "./screens/roadmap/lastView";

function start(path: string) {
  forgetList();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
  render(<App api={api} router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { api, router, at };
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const press = (name: "Problems" | "Roadmap" | "Wiki") => click(nav().getByRole("link", { name }));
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

test("Roadmap, a topic, a problem, Problems, Problems again, then Roadmap and Problems: the problem comes back", async () => {
  const { at } = start("/roadmap");
  await onRoadmap();
  await click(node("Sliding Window"));
  await click(problemLinks()[0] as Element);
  await onProblem();
  const opened = at();
  expect(opened).toMatch(/^\/problems\/[^/?]+/);

  await press("Problems");
  await onList();
  expect(at()).toBe("/problems");
  await press("Problems");
  expect(at()).toBe("/problems");
  await press("Roadmap");
  await onRoadmap();
  await press("Problems");
  await onProblem();
  expect(at()).toBe(opened);
});

test("Roadmap, a topic, a problem, Roadmap: the topic is selected and the graph scrolled as it was", async () => {
  const { at } = start("/roadmap");
  await onRoadmap();
  await click(node("Sliding Window"));
  await scroll(graph(), 60, 25);
  await click(problemLinks()[0] as Element);
  await onProblem();

  await press("Roadmap");
  await onRoadmap();
  expect(at()).toBe("/roadmap?topic=Sliding+Window");
  expect(node("Sliding Window").getAttribute("aria-current")).toBe("true");
  expect(graph().scrollTop).toBe(60);
  expect(graph().scrollLeft).toBe(25);
});

test("Roadmap, pressed on the roadmap, clears the topic, and the topic is then forgotten", async () => {
  const { at, api } = start("/roadmap");
  await onRoadmap();
  await click(node("Sliding Window"));
  expect(roadmapPlace(api).topic).toBe("Sliding Window");
  await press("Roadmap");
  expect(at()).toBe("/roadmap");
  expect(document.querySelector(".mc-node[aria-current]")).toBeNull();
  expect(roadmapPlace(api).topic).toBeUndefined();

  // Away and back, there is no topic to return to.
  await press("Wiki");
  await press("Roadmap");
  await onRoadmap();
  expect(at()).toBe("/roadmap");
});

test("a roadmap other than the first is kept by its id, and its topic is cleared on that one", async () => {
  const { at } = start("/roadmap/neetcode?topic=Stack");
  await onRoadmap();
  await press("Wiki");
  await press("Roadmap");
  expect(at()).toBe("/roadmap/neetcode?topic=Stack");
  await press("Roadmap");
  expect(at()).toBe("/roadmap/neetcode");
});

test("Problems, pressed on the list with filters, clears them; with none, it stays on the list", async () => {
  const { at } = start("/problems?difficulty=medium");
  await onList();
  await click(
    await screen.findByRole("link", { name: "Longest Substring Without Repeating Characters" }),
  );
  await onProblem();
  const opened = at();
  await press("Problems");
  expect(at()).toBe("/problems?difficulty=medium");
  await onList();
  await press("Problems");
  expect(at()).toBe("/problems");
  await onList();
  await press("Problems");
  expect(at()).toBe("/problems");
  await press("Roadmap");
  await press("Problems");
  expect(at()).toBe(opened);
});

test("an unopenable problem is forgotten, and the memories are plain data to read, write and clear", () => {
  const { api } = start("/roadmap");
  expect(lastOpened(api)).toBeUndefined();
  const problem = { slug: "two-sum", pathname: "/problems/two-sum", search: "?set=x" };
  rememberOpened(api, problem);
  expect(lastOpened(api)).toEqual(problem);
  // What is kept can be written as JSON and read back unchanged.
  expect(JSON.parse(JSON.stringify(lastOpened(api)))).toEqual(problem);
  forgetOpened(api);
  expect(lastOpened(api)).toBeUndefined();

  const place = { id: "neetcode", topic: "Stack", scrollTop: 5, scrollLeft: 9 };
  rememberRoadmap(api, place);
  expect(roadmapPlace(api)).toEqual(place);
  forgetRoadmap(api);
  expect(roadmapPlace(api)).toEqual({
    id: undefined,
    topic: undefined,
    scrollTop: 0,
    scrollLeft: 0,
  });
});

/*
 * A state machine: tab presses and problem opens in any order, against a model of what the user
 * expects. The app has to be where the model says after each step.
 */
type Where = "list" | "problem" | "roadmap" | "wiki";
interface Model {
  where: Where;
  /** The roadmap's topic: selected now, if on it, and the one it was left at. */
  topic: string | undefined;
  /** The open problem's address, once one is. */
  open: string | undefined;
}
type Step =
  | "press Problems"
  | "press Roadmap"
  | "press Wiki"
  | "select a topic"
  | "open a problem from the roadmap"
  | "open a problem from the list";

const TOPICS = ["Sliding Window", "Arrays & Hashing", "Linked List", "Stack"];

/** What the user expects at the address, after a step, per the tables in docs/architecture/ui.md. */
function expected(model: Model, step: Step, address: string, topic: string): Model {
  switch (step) {
    case "press Problems":
      // From a problem or the list, the list; from anywhere else, the open problem, else the list.
      if (model.where === "problem" || model.where === "list") return { ...model, where: "list" };
      return model.open ? { ...model, where: "problem" } : { ...model, where: "list" };
    case "press Roadmap":
      // On the roadmap, the topic is cleared; elsewhere it is where it was left.
      return model.where === "roadmap"
        ? { ...model, topic: undefined }
        : { ...model, where: "roadmap" };
    case "press Wiki":
      return { ...model, where: "wiki" };
    case "select a topic":
      return { ...model, topic };
    case "open a problem from the roadmap":
    case "open a problem from the list":
      return { ...model, where: "problem", open: address };
  }
}

function enabled(model: Model, panelHasProblems: boolean): Step[] {
  const steps: Step[] = ["press Problems", "press Roadmap", "press Wiki"];
  if (model.where === "roadmap") steps.push("select a topic");
  if (model.where === "roadmap" && model.topic && panelHasProblems) {
    steps.push("open a problem from the roadmap");
  }
  if (model.where === "list") steps.push("open a problem from the list");
  return steps;
}

const settled = async (where: Where) => {
  if (where === "roadmap") await onRoadmap();
  else if (where === "problem") await onProblem();
  else if (where === "list") await onList();
  else await screen.findByRole("heading", { level: 1 });
};

test("state machine: tab presses and problem opens leave the app where the model says", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.tuple(fc.nat(), fc.constantFrom(...TOPICS)), { minLength: 1, maxLength: 8 }),
      async (choices) => {
        const { at } = start("/roadmap");
        let model: Model = { where: "roadmap", topic: undefined, open: undefined };
        await settled("roadmap");
        const log: string[] = [];
        try {
          for (const [pick, topic] of choices) {
            const panelHasProblems = model.where === "roadmap" && problemLinks().length > 0;
            const options = enabled(model, panelHasProblems);
            const step = options[pick % options.length] as Step;
            log.push(step);
            let address = "";
            if (step === "press Problems") await press("Problems");
            else if (step === "press Roadmap") await press("Roadmap");
            else if (step === "press Wiki") await press("Wiki");
            else if (step === "select a topic") await click(node(topic));
            else if (step === "open a problem from the roadmap") {
              await click(problemLinks()[0] as Element);
            } else {
              await click(await screen.findByRole("link", { name: "Two Sum" }));
            }
            model = expected(model, step, address, topic);
            await settled(model.where);
            if (step.startsWith("open")) {
              address = at();
              expect(address).toMatch(/^\/problems\/[^/?]+/);
              model = { ...model, open: address };
            }
            const place =
              model.where === "list"
                ? "/problems"
                : model.where === "problem"
                  ? model.open
                  : model.where === "wiki"
                    ? "/wiki"
                    : `/roadmap${model.topic ? `?topic=${encodeURIComponent(model.topic).replace(/%20/g, "+").replace(/%26/g, "%26")}` : ""}`;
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
