import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import fc from "fast-check";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import type { Schemas } from "../../../api/client";
import { visuals } from "../../../api/mockVisuals";
import { themes } from "../../../theme/themes";
import { Markdown } from "../../workspace/Markdown";
import { graphPlayer, plainPlayer, player, still } from "./arbitrary";
import { namesAt } from "./Curves";
import { HIGHEST, layout, misfits, needs, toneOf } from "./Matrix";
import { PictureView } from "./Picture";
import { besideAt, besideLine, overlapping, sideOf, written } from "./Plot";
import { readMs, STEP_MS } from "./player";
import { wayOf } from "./Ring";
import { Visual } from "./Visual";
import { pictureWords } from "./words";

const consoleError = vi.spyOn(console, "error");

// React reports there what a boundary caught.
beforeEach(() => void consoleError.mockReset().mockImplementation(() => {}));
afterEach(() => void vi.useRealTimers());

const WINDOW = "visuals/longest-window.json";
const fixture = (name: string) => visuals[`visuals/${name}.json`] as Schemas["PageVisual"];
const steps = (name: string) => (fixture(name).visual as Schemas["VisualPlayer"]).steps;

function show(of: Schemas["PageVisual"], label = "The drawing") {
  return render(<Visual label={label} of={of} />, { wrapper: StrictMode });
}
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const slider = () => screen.getByRole<HTMLInputElement>("slider", { name: "Step" });
const said = () => document.querySelector("[aria-live]")?.textContent;
const count = () => screen.getByText(/^Step \d+ of \d+$/).textContent;
const plain = (text?: string) => text?.replaceAll("`", "").replaceAll("**", "");

test("an animation shows a step's picture, its caption and its lines of the code", () => {
  show(fixture("longest-window"), "The longest window");
  const figure = screen.getByRole("figure", { name: "The longest window" });
  expect(figure.querySelectorAll(".mc-pic-array-cell")).toHaveLength(6);
  expect(count()).toBe("Step 1 of 12");
  expect(slider().getAttribute("aria-valuetext")).toBe("Step 1 of 12");

  for (const [i, { say, lines }] of steps("longest-window").entries()) {
    expect(said()).toBe(plain(say));
    const marked = [...figure.querySelectorAll("pre > code")].flatMap((line, n) =>
      line.hasAttribute("data-mark") ? [n + 1] : [],
    );
    expect(marked).toEqual([...lines].sort((a, b) => a - b));
    if (i === 6) {
      expect(figure.querySelector(".mc-pic-array-window")?.getAttribute("data-mark")).toBe("bad");
    }
    click("Next");
  }
});

test("what is done has a tick in every picture of an algorithm, and nothing else has one", () => {
  const marks: Record<string, Schemas["Mark"]> = { "0": "done", "1": "now" };
  const nodes = [
    { id: "0", text: "A", x: 0, y: 0 },
    { id: "1", text: "B", x: 1, y: 0 },
  ];
  const pictures = [
    { kind: "array", cells: ["3", "1"], pointers: {}, marks },
    { kind: "row", cells: ["3", "1"], names: ["a", "b"], arrows: [], marks },
    {
      kind: "table",
      rows: ["a"],
      cols: ["b", "c"],
      cells: [["3", "1"]],
      arrows: [],
      marks: { "0,0": "done" },
    },
    { kind: "graph", nodes, edges: [], labels: {}, calls: [], marks },
  ] as unknown as Schemas["Picture"][];
  for (const picture of pictures) {
    const { container, unmount } = render(<PictureView picture={picture} all={[picture]} />);
    expect(container.querySelectorAll(".mc-pic-tick"), picture.kind).toHaveLength(1);
    unmount();
  }
});

test("a reader gets every step as a list", () => {
  show(fixture("tree-height"));
  const list = within(screen.getByRole("list", { name: "All steps" }));
  expect(list.getAllByRole("listitem").map((item) => item.textContent)).toEqual(
    steps("tree-height").map((step) => plain(step.say)),
  );
});

test("the captions and facts of every step keep their room, so that the buttons stay put", () => {
  const name = "longest-window";
  show(fixture(name));
  const rooms = (inside: string) =>
    [...document.querySelectorAll(`${inside} > .mc-player-room`)].map((room) => room.textContent);
  const captions = steps(name).map(({ say }) => plain(say));
  const facts = steps(name).map((step) =>
    step.facts.map((fact) => `${fact.name} ${fact.value}`).join(""),
  );
  for (let at = 0; at < captions.length; at++) {
    expect(rooms(".mc-player-say")).toEqual(captions);
    expect(rooms(".mc-player-facts")).toEqual(facts);
    click("Next");
  }
});

test("code too tall for its box follows the lines of the step", () => {
  // jsdom lays nothing out: the box is 100 px tall at the top of the page, a line of code 20 px.
  const tall = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
  const rect = vi.spyOn(Element.prototype, "getBoundingClientRect");
  onTestFinished(() => {
    tall.mockRestore();
    rect.mockRestore();
  });
  rect.mockImplementation(function (this: Element) {
    const pre = this.closest("pre");
    if (!pre) return new DOMRect(0, 0, 300, 100);
    const line = [...pre.children].indexOf(this);
    return new DOMRect(0, line * 20 - (pre.parentElement?.scrollTop ?? 0), 300, 20);
  });
  show(fixture("longest-window"));
  const box = screen.getByRole("group", { name: "Code" });
  for (const { lines } of steps("longest-window")) {
    const top = (Math.min(...lines) - 1) * 20;
    const height = Math.max(...lines) * 20 - top;
    // In the middle, or from the first of them where they do not all fit.
    expect(box.scrollTop).toBe(top - Math.max(0, 100 - height) / 2);
    click("Next");
  }
});

test("Back undoes Next, Next undoes Back, at any step of any kind of picture", () => {
  for (const [path, of] of Object.entries(visuals)) {
    if (!of.visual || !("steps" in of.visual)) continue;
    const { container } = show(of, path);
    const last = of.visual.steps.length - 1;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: last }), (at) => {
        fireEvent.change(slider(), { target: { value: String(at) } });
        const before = container.cloneNode(true);
        const [there, back] = at === last ? ["Back", "Next"] : ["Next", "Back"];
        click(there as string);
        expect(container.isEqualNode(before)).toBe(false);
        click(back as string);
        expect(container.isEqualNode(before)).toBe(true);
      }),
      { numRuns: 25 },
    );
    cleanup();
  }
});

test("Back undoes Next where the links change from step to step too", () => {
  const stepped = graphPlayer.chain((visual) =>
    fc.record({ visual: fc.constant(visual), at: fc.nat({ max: visual.steps.length - 2 }) }),
  );
  fc.assert(
    fc.property(stepped, ({ visual, at }) => {
      // Of the run before, which may have failed: shrinking needs a clean page.
      cleanup();
      const { container } = show({ visual });
      fireEvent.change(slider(), { target: { value: String(at) } });
      const before = container.cloneNode(true);
      click("Next");
      click("Back");
      expect(container.isEqualNode(before)).toBe(true);
    }),
    { numRuns: 40 },
  );
}, 30_000);

/** Where everything of a drawing is: its size, its nodes, and each link and label by its key. */
function places(container: Element) {
  const svg = container.querySelector(".mc-picture svg");
  const by = (name: string, what: string[]) =>
    [...(svg?.querySelectorAll(`[data-${name}]`) ?? [])].map(
      (one) =>
        [
          one.getAttribute(`data-${name}`) as string,
          what.map((attribute) => one.getAttribute(attribute)).join(" "),
        ] as const,
    );
  return {
    size: [svg?.getAttribute("width"), svg?.getAttribute("height")],
    nodes: [...(svg?.querySelectorAll("rect") ?? [])].map(
      (rect) => rect.outerHTML.match(/x=.*/)?.[0],
    ),
    links: by("edge", ["d"]),
    labels: by("label", ["x", "y", "style"]),
  };
}

test("nothing of a drawing moves as its links come and go", () => {
  fc.assert(
    fc.property(graphPlayer, (visual) => {
      cleanup();
      const { container } = show({ visual });
      const seen = new Map<string, string>();
      const first = places(container);
      for (const _ of visual.steps) {
        const now = places(container);
        expect(now.size).toEqual(first.size);
        expect(now.nodes).toEqual(first.nodes);
        for (const [kind, drawn] of [
          ["link", now.links],
          ["label", now.labels],
        ] as const) {
          for (const [key, place] of drawn) {
            const id = `${kind} ${key}`;
            expect(place).toBe(seen.get(id) ?? place);
            seen.set(id, place);
          }
        }
        click("Next");
      }
    }),
    { numRuns: 60 },
  );
}, 30_000);

test("plays only when asked to, stops at the end, and plays again from the start", () => {
  vi.useFakeTimers();
  show(fixture("longest-window"));
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  wait(60_000);
  expect(count()).toBe("Step 1 of 12");

  click("Play");
  expect(count()).toBe("Step 2 of 12");
  wait(STEP_MS - 1);
  expect(count()).toBe("Step 2 of 12");
  wait(1);
  expect(count()).toBe("Step 3 of 12");
  click("Pause");
  wait(60_000);
  expect(count()).toBe("Step 3 of 12");

  click("Play");
  click("Next");
  wait(60_000);
  expect(count()).toBe("Step 5 of 12");

  click("Play");
  for (let i = 0; i < 12; i++) wait(STEP_MS);
  expect(count()).toBe("Step 12 of 12");
  click("Again");
  expect(count()).toBe("Step 1 of 12");
  wait(STEP_MS);
  expect(count()).toBe("Step 2 of 12");
});

/** Lets the test say what is in view, and the system whether things may move. */
function viewer({ still = false } = {}) {
  const watched: { element: Element; say: (seen: boolean) => void }[] = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private readonly tell: (entries: unknown[]) => void) {}
      observe(element: Element) {
        const say = (seen: boolean) =>
          this.tell([
            {
              rootBounds: { height: 900 },
              intersectionRect: { height: 200 },
              intersectionRatio: seen ? 1 : 0,
            },
          ]);
        watched.push({ element, say });
      }
      disconnect() {
        watched.splice(0, watched.length, ...watched.filter((one) => one.element.isConnected));
      }
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: still && query.includes("reduced-motion"),
  }));
  onTestFinished(() => void vi.unstubAllGlobals());
  return (seen: boolean) => act(() => watched.at(-1)?.say(seen));
}

test("an animation without code plays by itself once it is in view, and then waits", () => {
  vi.useFakeTimers();
  const see = viewer();
  show(fixture("cache-miss"));
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  wait(60_000);
  expect(count()).toBe("Step 1 of 3");
  expect(button("Play")).toBeTruthy();
  see(true);
  expect(button("Pause")).toBeTruthy();
  // Nothing moves in the first step: it stays for the time to read it.
  const [first] = steps("cache-miss");
  wait(readMs(first?.say ?? "") - 1);
  expect(count()).toBe("Step 1 of 3");
  wait(1);
  expect(count()).toBe("Step 2 of 3");
  // On its way, and not there yet.
  wait(100);
  expect(document.querySelectorAll(".mc-travellers circle")).toHaveLength(1);
  expect(document.querySelector(".mc-tag[data-mark='bad']")).toBeNull();
  wait(2500);
  expect(document.querySelector(".mc-travellers")).toBeNull();
  expect(document.querySelector(".mc-tag[data-mark='bad']")?.textContent).toBe("miss");
  wait(20_000);
  wait(20_000);
  expect(count()).toBe("Step 3 of 3");
  expect(button("Again")).toBeTruthy();
  see(false);
  see(true);
  wait(60_000);
  expect(count()).toBe("Step 3 of 3");
});

test("where the system asks for no movement, nothing plays or moves unless it is asked to", () => {
  vi.useFakeTimers();
  const see = viewer({ still: true });
  show(fixture("cache-miss"));
  see(true);
  act(() => void vi.advanceTimersByTime(60_000));
  expect(count()).toBe("Step 1 of 3");
  click("Next");
  expect(document.querySelector(".mc-travellers")).toBeNull();
  expect(document.querySelector(".mc-tag[data-mark='bad']")?.textContent).toBe("miss");
});

test("a key walks clockwise around a ring, and past the top, before its step is done", () => {
  expect(wayOf(10, 25, 100)).toBeCloseTo(0.15);
  expect(wayOf(90, 10, 100)).toBeCloseTo(0.2);
  vi.useFakeTimers();
  const see = viewer();
  show(fixture("key-ring"));
  // The server that has not joined yet is not drawn, and not said.
  expect(document.querySelectorAll(".mc-ring-node")).toHaveLength(4);
  const [first] = steps("key-ring");
  expect(first && pictureWords(first.picture)).toBe(
    "4 servers, 0 to 100; 1 at 0; 2 at 25; 3 at 50; 4 at 75",
  );
  see(true);
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  const key = () => document.querySelector(".mc-travellers g")?.getAttribute("transform");
  wait(readMs(first?.say ?? ""));
  expect(count()).toBe("Step 2 of 3");
  wait(100);
  const early = key();
  wait(700);
  const later = key();
  expect(later).not.toBe(early);
  wait(1500);
  expect(key()).not.toBe(later);
  const there = key();
  wait(100);
  expect(key()).toBe(there);
  wait(20_000);
  expect(count()).toBe("Step 3 of 3");
  expect(document.querySelectorAll(".mc-ring-node")).toHaveLength(5);
  expect(document.querySelector(".mc-ring-node[data-mark='now'] text")?.textContent).toBe("5");
});

test("two keys at one place of a ring, and two equal arcs, are all drawn", () => {
  const [, second] = steps("key-ring");
  if (second?.picture.kind !== "ring") throw new Error("the fixture has changed");
  const { keys, arcs } = second.picture;
  const twice = { ...second.picture, keys: [...keys, ...keys], arcs: [...arcs, ...arcs] };
  const { container } = render(<PictureView picture={twice} all={[twice]} />);
  expect(container.querySelectorAll(".mc-ring-start")).toHaveLength(2);
  expect(container.querySelectorAll(".mc-ring-arc")).toHaveLength(2);
  expect(consoleError).not.toHaveBeenCalled();
});

test("curves are named where they end, and no name is over another", () => {
  show(fixture("pairs-or-lookups"));
  const figure = screen.getByRole("figure");
  expect(figure.querySelector(".mc-sr-only")?.textContent).toBe(
    "O(n²): 100 steps at 10 items; O(n): 20 steps at 20 items",
  );
  expect(figure.querySelector(".mc-curves-top")?.textContent).toBe("O(n²)");
  // The lowest keeps its place, and those over it make room.
  expect(namesAt([100, 98, 40, 99], 200)).toEqual([100, 66, 40, 83]);
  fc.assert(
    fc.property(fc.array(fc.integer({ min: 46, max: 254 }), { maxLength: 6 }), (ends) => {
      const names = namesAt(ends, 254).sort((a, b) => a - b);
      for (const [i, name] of names.entries()) {
        if (i > 0) expect(name - (names[i - 1] ?? 0)).toBeGreaterThanOrEqual(17);
      }
    }),
  );
});

test("two groups differ in shape and fill, their areas too, and the legend shows both", () => {
  show(fixture("two-sides"));
  const [straight] = document.querySelectorAll(".mc-plot");
  if (!straight) throw new Error("no plot");
  const shape = (group: string) =>
    [...straight.querySelectorAll(`.mc-plot-drawing .mc-plot-point[data-group="${group}"]`)].map(
      (point) => point.querySelector(".mc-plot-shape")?.tagName,
    );
  expect(new Set(shape("0"))).toEqual(new Set(["circle"]));
  expect(new Set(shape("1"))).toEqual(new Set(["rect"]));
  const areas = [...straight.querySelectorAll<SVGPathElement>(".mc-plot-area")];
  expect(areas.map((area) => area.dataset.group)).toEqual(["0", "1"]);
  // The second group's area is hatched, so that it differs from the first in grey.
  expect(areas[0]?.style.fill).toBe("");
  expect(areas[1]?.style.fill).toMatch(/-hatch/);
  const legend = [...straight.querySelectorAll(".mc-plot-legend li")];
  expect(legend.map((item) => item.textContent)).toEqual(["passed", "failed"]);
  expect(legend.map((item) => item.querySelector(".mc-plot-shape")?.tagName)).toEqual([
    "circle",
    "rect",
  ]);
  // A reader that does not see it gets the axes and the groups, and the caption says the rest.
  expect(document.querySelector(".mc-sr-only")?.textContent).toContain(
    "hours of sleep against hours of study; passed (circles); failed (squares)",
  );
  // A point on the wrong side is marked, with a ring around it.
  expect(straight.querySelectorAll('.mc-plot-point[data-mark="bad"] .mc-plot-halo')).toHaveLength(
    1,
  );
  expect(consoleError).not.toHaveBeenCalled();
});

test("from one step to the next a point slides, and is not drawn again", () => {
  show(fixture("k-means"));
  const centers = () => [...document.querySelectorAll<SVGGElement>(".mc-plot-point[data-big]")];
  const [first] = centers();
  const before = first?.style.transform;
  expect(before).toMatch(/^translate\(/);
  click("Next");
  click("Next");
  expect(centers()[0]).toBe(first);
  expect(first?.style.transform).not.toBe(before);
  // The points take the shape of their center.
  const groups = () =>
    new Set(
      [...document.querySelectorAll<SVGGElement>(".mc-plot-point")].map((p) => p.dataset.group),
    );
  expect(groups()).toEqual(new Set(["0", "1", "2"]));
});

test("a label is written on the left where the right has no room", () => {
  expect(besideAt("king", 100, 4.5, 320)).toEqual({ left: 108.5, anchor: "start", at: 8.5 });
  expect(besideAt("queen", 300, 4.5, 320)).toEqual({ left: 256.5, anchor: "end", at: -8.5 });
});

test("the name of a line that ends on the right is clear of it", () => {
  // Beside its end where there is room; else over a line that rises or is flat, under one that falls.
  expect(besideLine("start", 200, 100, 280)).toBe(0);
  expect(besideLine("end", 200, 100, 280)).toBe(-13);
  expect(besideLine("end", 100, 100, 280)).toBe(-13);
  expect(besideLine("end", 50, 100, 280)).toBe(13);
  // The axis is under it.
  expect(besideLine("end", 50, 275, 280)).toBe(-13);
});

test("the label of a point is clear of the lines through it", () => {
  const axis = { name: "x", from: 0, to: 10 };
  const point = { x: 5, y: 5, label: "100", big: false, group: null, mark: null };
  const side = (lines: [number, number][][], of = point) =>
    sideOf(
      {
        across: axis,
        up: axis,
        equal: false,
        groups: [],
        areas: [],
        points: [of],
        lines: lines.map((points) => ({
          points: points.map(([x, y]) => ({ x, y })),
          name: null,
          dashed: false,
          closed: false,
          arrow: false,
          mark: null,
        })),
      },
      of,
    );
  const flat: [number, number][] = [
    [0, 5],
    [10, 5],
  ];
  const upright: [number, number][] = [
    [5, 5],
    [5, 10],
  ];
  const down: [number, number][] = [
    [5, 0],
    [5, 5],
  ];
  expect(side([])).toBe("right");
  expect(side([], { ...point, x: 10 })).toBe("left");
  expect(side([flat])).toBe("over");
  expect(side([flat, upright])).toBe("under");
  // The right half of a line leaves the left free; with a line through all four it stays beside.
  expect(
    side([
      [
        [5, 5],
        [10, 5],
      ],
      upright,
      down,
    ]),
  ).toBe("left");
  expect(side([flat, upright, down])).toBe("right");
});

test("the end of an axis has commas from 10,000 and a true minus", () => {
  expect([0.25, 2026, 24_000, -0.5, -90].map(written)).toEqual([
    "0.25",
    "2026",
    "24,000",
    "−0.5",
    "−90",
  ]);
});

test("a name on the left ends at its line, whatever scene.css says of the texts of a scene", () => {
  show(fixture("fit-gaps"));
  const name = [...document.querySelectorAll<SVGTextElement>(".mc-plot-line .mc-plot-label")][0];
  expect(name?.textContent).toBe("ŷ");
  expect(name?.style.textAnchor).toBe("end");
});

test("no text of a plot of the fixtures is over another, as pack check says", () => {
  const plots = [...Object.values(visuals)].flatMap(({ visual }) => {
    const all = visual && "steps" in visual ? visual.steps.map((one) => one.picture) : [];
    const drawn =
      visual && "columns" in visual ? visual.columns.flatMap((one) => one.pictures) : [];
    return [...all, ...drawn].filter((one) => one.kind === "plot");
  });
  expect(plots.length).toBeGreaterThan(10);
  for (const plot of plots) expect(overlapping(plot)).toEqual([]);
  const [one] = plots;
  if (!one) throw new Error("no plot");
  const near = { x: one.across.from, y: one.up.from, big: false, group: null, mark: null };
  expect(
    overlapping({
      ...one,
      points: [
        { ...near, label: "king" },
        { ...near, label: "queen" },
      ],
      lines: [],
    }),
  ).toEqual([["king", "queen"]]);
});

type Matrix = Schemas["MatrixPicture"];
/** The matrices of a fixture: one in each step of an animation, one in each column of a still. */
const matricesOf = (name: string): Matrix[] => {
  const { visual } = fixture(name);
  const pictures =
    visual && "steps" in visual
      ? visual.steps.map((one) => one.picture)
      : visual
        ? visual.columns.flatMap((one) => one.pictures)
        : [];
  return pictures.filter((one): one is Matrix & { kind: "matrix" } => one.kind === "matrix");
};
const shadeOf = (cell: Element) => Number((cell as SVGElement).style.getPropertyValue("--share"));

test("a cell is shaded by its number, which is written in it, and a mask hides cells", () => {
  show(fixture("attention"));
  const [every, masked] = [...document.querySelectorAll(".mc-matrix")];
  if (!every || !masked) throw new Error("no matrices");
  const fills = (of: Element) => [...of.querySelectorAll(".mc-matrix-fill")];
  expect(fills(every)).toHaveLength(36);
  expect(fills(masked)).toHaveLength(36);
  expect(masked.querySelectorAll(".mc-matrix-cell[data-hidden]")).toHaveLength(15);
  expect(every.querySelectorAll(".mc-matrix-cell[data-hidden]")).toHaveLength(0);
  // What is written is the number the shade stands for: weights are shaded as they are.
  const numbers = [...every.querySelectorAll(".mc-matrix-number")];
  expect(numbers).toHaveLength(36);
  numbers.forEach((number, i) => {
    const share = shadeOf(fills(every)[i] as Element);
    expect(Math.abs(Number(number.textContent) - share)).toBeLessThan(0.006);
  });
  // Each row of the weights adds up to 1, with and without the mask.
  for (const picture of matricesOf("attention")) {
    for (const row of picture.grids[0]?.cells ?? []) {
      const total = row.reduce((sum, cell) => sum + Number(cell?.text ?? 0), 0);
      expect(Math.abs(total - 1)).toBeLessThan(0.04);
    }
  }
  // The names of the rows and the columns are the words.
  expect([...every.querySelectorAll(".mc-matrix-name")].map((one) => one.textContent)).toEqual([
    ...["the", "cat", "sat", "on", "the", "mat"],
    ...["the", "cat", "sat", "on", "the", "mat"],
  ]);
  expect(consoleError).not.toHaveBeenCalled();
});

test("a reader that does not see the shades gets the numbers and the names", () => {
  show(fixture("attention"));
  const words = [...document.querySelectorAll(".mc-sr-only")].map((one) => one.textContent).join();
  expect(words).toContain(
    "weights (6 × 6), rows and columns the, cat, sat, on, the, mat: the: 0.49 0.11 0.07 0.07 0.18 0.08 | cat:",
  );
  expect(words).toContain("the: 1 hidden hidden hidden hidden hidden | cat: 0.21 0.79 hidden");
  const matrix = {
    kind: "matrix",
    signs: ["="],
    grids: [
      {
        title: "weights",
        rows: ["a", "b"],
        cols: ["a", "b"],
        cells: [
          [{ shade: 1, text: "1" }, null],
          [
            { shade: 0.4, text: "0.4" },
            { shade: 0.6, text: "0.6" },
          ],
        ],
      },
      { rows: [], cols: ["x", "y"], cells: [[{ shade: 0 }, { shade: 1 }]] },
    ],
  } as unknown as Schemas["Picture"];
  // As `crates/morecode/src/visuals.rs` says it in a terminal.
  expect(pictureWords(matrix)).toBe(
    "weights (2 × 2), rows and columns a, b: a: 1 hidden | b: 0.4 0.6 = grid (1 × 2), columns x, y",
  );
});

test("a window slides from one place to the next, and the cell being written is marked", () => {
  show(fixture("slide-filter"));
  const window = () => document.querySelector<SVGRectElement>(".mc-matrix-window");
  const hidden = () => document.querySelectorAll(".mc-matrix-cell[data-hidden]").length;
  // Nothing is written yet, and there is nothing to slide.
  expect([window(), hidden()]).toEqual([null, 16]);
  click("Next");
  const start = window();
  const before = start?.style.transform;
  expect(before).toMatch(/^translate\(/);
  expect(start?.getAttribute("data-mark")).toBe("now");
  expect(document.querySelectorAll(".mc-matrix-cell[data-mark='now']")).toHaveLength(1);
  expect(hidden()).toBe(15);
  click("Next");
  // The same window, moved: it is not drawn again.
  expect(window()).toBe(start);
  expect(window()?.style.transform).not.toBe(before);
  expect(hidden()).toBe(14);
  expect(consoleError).not.toHaveBeenCalled();
});

test("a mark that is done has a tick in a cell, as the cells of a table have", () => {
  const picture = {
    kind: "matrix",
    signs: [],
    grids: [
      {
        rows: [],
        cols: [],
        marks: { "0,1": "done", "0,0": "bad" },
        cells: [[{ shade: 0 }, { shade: 1 }]],
      },
    ],
  } as unknown as Schemas["Picture"];
  const { container } = render(<PictureView picture={picture} all={[picture]} />);
  expect(container.querySelectorAll(".mc-pic-tick")).toHaveLength(1);
  expect(container.querySelectorAll(".mc-matrix-frame")).toHaveLength(2);
});

test("grids are side by side where the cells have room for what is in them, and stacked if not", () => {
  const [filter] = matricesOf("slide-filter");
  if (!filter) throw new Error("no matrix");
  const stacked = layout(filter, 320);
  const side = layout(filter, 600);
  expect([stacked.side, side.side]).toEqual([false, true]);
  // The filter is smaller than the image, as it is: one size of cell.
  expect(new Set(side.grids.map((one) => one.cell)).size).toBe(1);
  expect(side.height).toBeLessThan(stacked.height);
  expect(side.signs).toHaveLength(2);
  // With names that fill their cells, side by side the cells would be too small.
  const crowded = structuredClone(filter);
  for (const grid of crowded.grids) grid.cols = grid.cells[0]?.map(() => "abcdefgh") ?? [];
  expect(layout(crowded, 600).side).toBe(false);
});

test("what pack check lets through fits a narrow page, and what it does not does not", () => {
  const all = Object.keys(visuals).flatMap((path) => matricesOf(path.slice(8, -5)));
  expect(all.length).toBeGreaterThan(10);
  for (const matrix of all) expect(misfits(matrix)).toEqual([]);
  const [filter] = matricesOf("slide-filter");
  if (!filter) throw new Error("no matrix");
  const long = structuredClone(filter);
  const [image] = long.grids;
  if (!image) throw new Error("no grid");
  // Six columns of six characters, with room for 40 px.
  for (const row of image.cells) for (const cell of row) if (cell) cell.text = "-12.345";
  expect(needs(image)).toBeGreaterThan(40);
  expect(misfits(long)).toContain("grid 1");
  // Twelve rows of three grids are higher than the page lets them be.
  const tall = structuredClone(filter);
  for (const grid of tall.grids) {
    grid.cells = Array.from({ length: 12 }, () => grid.cells[0] ?? []);
  }
  expect(misfits(tall)).toContain("height");
  expect(HIGHEST).toBe(720);
});

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
};

test("a number is ink on the light half and paper on the dark half, with a halo of the other", () => {
  expect(themes.map((theme) => theme.color.scheme).sort()).toEqual(["dark", "light"]);
  for (const { name, color } of themes) {
    const { ink, card } = color as unknown as Record<string, string>;
    if (!(ink && card)) throw new Error(`${name} has no ink or card`);
    for (let shade = 0; shade <= 1.0001; shade += 0.05) {
      const [text, halo] = toneOf(shade) === "ink" ? [ink, card] : [card, ink];
      // Whatever the cell behind it is, the digits have the contrast of ink and paper on their halo.
      expect(contrast(text, halo), `${name} at ${shade}`).toBeGreaterThanOrEqual(7);
    }
    // At the ends, where the halo is the cell itself, it is the whole of it.
    expect(toneOf(0)).toBe("ink");
    expect(toneOf(1)).toBe("paper");
  }
});

test("a drawing of a system says in words what it shows", () => {
  show(fixture("read-times"));
  const figure = screen.getByRole("figure");
  const words = [...figure.querySelectorAll(".mc-sr-only")].map((one) => one.textContent);
  expect(words).toEqual([
    "Database: 50 ms; Cache: 1 ms",
    "key, last read; feed, 2 min; cart, 30 min",
  ]);
  expect(figure.querySelector(".mc-still-note b")?.textContent).toBe("50 times");
});

test("a quote that starts with More detail is a fold, and any other is a quote", () => {
  const text =
    "> **More detail.**\n>\n> - One\n> - Two\n\n> **More detail.** In a sentence.\n\n> Said.";
  const { container } = render(<Markdown text={text} />);
  const fold = container.querySelector("details");
  expect(fold?.open).toBe(false);
  expect(fold?.querySelector("summary")?.textContent).toBe("More detail");
  expect([...(fold?.querySelectorAll("li") ?? [])].map((li) => li.textContent)).toEqual([
    "One",
    "Two",
  ]);
  expect(fold?.textContent).not.toContain("More detail.");
  expect(container.querySelectorAll("blockquote")).toHaveLength(2);
});

test("the arrow keys step it, from the figure and from its buttons", () => {
  show(fixture("fewest-coins"));
  const figure = screen.getByRole("figure");
  expect(figure.tabIndex).toBe(0);
  const press = (target: Element, key: string, more = {}) =>
    fireEvent.keyDown(target, { key, ...more });
  expect(press(figure, "ArrowRight")).toBe(false);
  expect(count()).toBe("Step 2 of 14");
  press(button("Next"), "ArrowRight");
  expect(count()).toBe("Step 3 of 14");
  press(figure, "ArrowLeft");
  press(figure, "ArrowLeft");
  press(figure, "ArrowLeft");
  expect(count()).toBe("Step 1 of 14");
  // Browsers' own: the slider's keys, and Alt and an arrow for the history.
  expect(press(slider(), "ArrowRight")).toBe(true);
  expect(press(figure, "ArrowRight", { altKey: true })).toBe(true);
  expect(press(figure, "ArrowDown")).toBe(true);
  expect(count()).toBe("Step 1 of 14");
});

test("a button that has nothing to do says so and keeps the focus", () => {
  show(fixture("common-letters"));
  expect(button("Back").getAttribute("aria-disabled")).toBe("true");
  const last = steps("common-letters").length;
  fireEvent.change(slider(), { target: { value: String(last - 2) } });
  button("Next").focus();
  click("Next");
  expect(button("Next").getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(button("Next"));
  click("Next");
  expect(count()).toBe(`Step ${last} of ${last}`);
});

test("three columns ask for less room than two, so that a wide page fits them side by side", () => {
  const drawing = fixture("up-and-down").visual as Schemas["VisualStill"];
  const room = (columns: number) => {
    const { container, unmount } = show({
      visual: { ...drawing, columns: Array(columns).fill(drawing.columns[0]) },
    });
    const style = container.querySelector<HTMLElement>(".mc-still-columns")?.style;
    unmount();
    return Number.parseInt(style?.getPropertyValue("--room") ?? "", 10);
  };
  // A lesson gives its drawings 692 px, with 16 px between two columns.
  expect(3 * room(3) + 2 * 16).toBeLessThanOrEqual(692);
  expect(room(2)).toBeGreaterThan(room(3));
});

test("a still drawing has its pictures and its caption, and nothing to press", () => {
  show(fixture("up-and-down"));
  const figure = screen.getByRole("figure");
  expect(figure.querySelectorAll("svg")).toHaveLength(2);
  expect(figure.textContent).toContain("Up: children report");
  expect(figure.querySelector("figcaption")?.textContent).toMatch(/^Height is reported up/);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByRole("slider")).toBeNull();
});

test("any valid data draws, at every step", () => {
  fc.assert(
    fc.property(fc.oneof(player, plainPlayer, still), (visual) => {
      const { container } = show({ visual });
      expect(container.querySelector(".mc-visual-broken")).toBeNull();
      if ("steps" in visual) {
        for (const { say } of visual.steps) {
          expect(said()).toBe(plain(say));
          expect(container.querySelector(".mc-picture")?.childElementCount).toBeGreaterThan(0);
          expect(container.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
          click("Next");
        }
      }
      expect(container.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
      cleanup();
    }),
    { numRuns: 60 },
  );
  // Nor does React complain, of two things with one key for example.
  expect(consoleError).not.toHaveBeenCalled();
}, 30_000);

/** `json` with one of its values, however deep, replaced by `by`. */
function spoilt(json: unknown, at: number, by: unknown): unknown {
  const places: [Record<string, unknown>, string][] = [];
  const copy = structuredClone({ json });
  const visit = (value: unknown) => {
    if (typeof value !== "object" || value === null) return;
    for (const key of Object.keys(value)) {
      places.push([value as Record<string, unknown>, key]);
      visit((value as Record<string, unknown>)[key]);
    }
  };
  visit(copy);
  const [holder, key] = places[at % places.length] as [Record<string, unknown>, string];
  holder[key] = by;
  return copy.json;
}

test("data that is wrong never blanks the page around it", () => {
  const anything = fc.oneof(fc.jsonValue(), fc.constant(undefined));
  const wrong = fc.oneof(
    anything,
    fc
      .tuple(fc.oneof(player, plainPlayer, still), fc.nat(), anything)
      .map(([visual, at, by]) => spoilt(visual, at, by)),
  );
  fc.assert(
    fc.property(wrong, (visual) => {
      const text = "Before.\n\n![It](visuals/it.json)\n\nAfter.";
      const of = { "visuals/it.json": { visual } } as Record<string, Schemas["PageVisual"]>;
      const { container } = render(<Markdown text={text} visuals={of} />);
      expect(container.textContent).toContain("Before.");
      expect(container.textContent).toContain("After.");
      expect(container.querySelector(".mc-visual figure")).not.toBeNull();
      cleanup();
    }),
    { numRuns: 150 },
  );
}, 30_000);

test("the page says what is wrong with a file, and shows the rest", () => {
  const reason = "step 3: lines has 12; the code has lines 1 to 9";
  const text = `![The heights](visuals/wrong.json)\n\n![The window](${WINDOW})`;
  const of = { ...visuals, "visuals/wrong.json": { error: reason } };
  const { container } = render(<Markdown text={text} visuals={of} />);
  expect(container.textContent).toContain(`The heights cannot be shown: ${reason}`);
  expect(screen.getByRole("figure", { name: "The window" })).toBeTruthy();
});

test("a visual inside a sentence is named, and an image of the pack is still an image", () => {
  const image = "data:image/png;base64,AA==";
  const text = `See ![the window](${WINDOW}) here.\n\n![A picture](a.png)`;
  const { container } = render(
    <Markdown text={text} visuals={visuals} images={{ "a.png": image }} />,
  );
  expect(container.textContent).toContain(
    "See [the window: it must be a paragraph of its own] here.",
  );
  expect(screen.queryByRole("figure")).toBeNull();
  expect(screen.getByRole("img", { name: "A picture" }).getAttribute("src")).toBe(image);
});
