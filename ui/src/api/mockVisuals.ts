/* The visuals of the fixture pack, as the server gives them. */
import attention from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/attention.json";
import bowl from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/bowl.json";
import cacheMiss from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/cache-miss.json";
import commonLetters from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/common-letters.json";
import fewestCoins from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/fewest-coins.json";
import fewestSteps from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/fewest-steps.json";
import fitGaps from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/fit-gaps.json";
import kMeans from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/k-means.json";
import keyRing from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/key-ring.json";
import longestWindow from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/longest-window.json";
import lookUp from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/look-up.json";
import pairsOrLookups from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/pairs-or-lookups.json";
import readTimes from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/read-times.json";
import repeatedCalls from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/repeated-calls.json";
import reverseList from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/reverse-list.json";
import slideFilter from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/slide-filter.json";
import treeHeight from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/tree-height.json";
import twoSides from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/two-sides.json";
import twoWindows from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/two-windows.json";
import upAndDown from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/up-and-down.json";
import type { Schemas } from "./client";

type Picture = Schemas["Picture"];

/** What a pack may leave out, and the server puts in. */
type Flat = Exclude<Picture["kind"], "scene" | "plot" | "matrix">;
const DEFAULTS: { [K in Flat]: Partial<Extract<Picture, { kind: K }>> } = {
  array: { pointers: {}, marks: {} },
  row: { marks: {}, arrows: [] },
  table: { marks: {}, arrows: [] },
  graph: { directed: false, marks: {}, labels: {} },
  bars: {},
  records: { marks: {}, notes: {} },
  curves: {},
  ring: { keys: [], arcs: [], marks: {}, gone: [], hidden: [], title: null, note: null },
};

type Scene = Schemas["ScenePicture"];
const each = <T extends object>(of: Record<string, object> | undefined, defaults: Partial<T>) =>
  Object.fromEntries(Object.entries(of ?? {}).map(([key, one]) => [key, { ...defaults, ...one }]));
const layout = (one: Scene["wide"]) => ({
  ...one,
  places: each<Schemas["ScenePlace"]>(one.places, { scale: 1, beside: false }),
  routes: one.routes ?? {},
});
/** As `DEFAULTS`, for what a scene has in it too. */
const scene = (one: Scene): object => ({
  ...{ marks: {}, filled: {}, badges: {}, values: {}, back: [], hidden: [] },
  ...one,
  wide: layout(one.wide),
  narrow: one.narrow ? layout(one.narrow) : null,
  parts: one.parts.map((part) => ({ ...{ caches: false, big: false }, ...part })),
  wires: (one.wires ?? []).map((wire) => ({ ...{ plain: false }, ...wire })),
  moves: (one.moves ?? []).map((move) => ({
    ...{ round: false },
    ...move,
    along: move.along.map((hop) => ({ ...{ back: false }, ...hop })),
  })),
});

type Plot = Schemas["PlotPicture"];
/** As `DEFAULTS`, for a plot and what is in it. */
const plot = (one: Plot): object => ({
  ...{ equal: false, groups: [], points: [], lines: [], areas: [] },
  ...one,
  points: (one.points ?? []).map((point) => ({ ...{ big: false }, ...point })),
  lines: (one.lines ?? []).map((line) => ({
    ...{ dashed: false, closed: false, arrow: false },
    ...line,
  })),
});

type MatrixGrid = Schemas["MatrixGrid"];
/** As `DEFAULTS`, for a matrix and its grids. */
const matrix = (one: Schemas["MatrixPicture"]): object => ({
  ...{ signs: [] },
  ...one,
  grids: one.grids.map((grid: MatrixGrid) => ({ ...{ rows: [], cols: [], marks: {} }, ...grid })),
});

interface Written {
  steps?: { picture: { kind: string } }[];
  columns?: { pictures: { kind: string }[] }[];
}

const picture = (one: { kind: string }) =>
  one.kind === "scene"
    ? scene(one as unknown as Scene)
    : one.kind === "plot"
      ? plot(one as unknown as Plot)
      : one.kind === "matrix"
        ? matrix(one as unknown as Schemas["MatrixPicture"])
        : { ...DEFAULTS[one.kind as Flat], ...one };

/** A visual of a pack's file as the server gives it. */
export const served = (file: Written) =>
  (file.steps
    ? {
        ...file,
        steps: file.steps.map((step) => ({
          ...{ facts: [], lines: [] },
          ...step,
          picture: picture(step.picture),
        })),
      }
    : {
        ...file,
        columns: file.columns?.map((column) => ({
          ...column,
          pictures: column.pictures.map(picture),
        })),
      }) as unknown as Schemas["Visual"];

export const visuals: Record<string, Schemas["PageVisual"]> = Object.fromEntries(
  Object.entries({
    "longest-window": longestWindow,
    "two-windows": twoWindows,
    "tree-height": treeHeight,
    "up-and-down": upAndDown,
    "fewest-coins": fewestCoins,
    "repeated-calls": repeatedCalls,
    "common-letters": commonLetters,
    "fewest-steps": fewestSteps,
    "reverse-list": reverseList,
    "cache-miss": cacheMiss,
    "key-ring": keyRing,
    "pairs-or-lookups": pairsOrLookups,
    "read-times": readTimes,
    "fit-gaps": fitGaps,
    bowl,
    "two-sides": twoSides,
    "k-means": kMeans,
    "slide-filter": slideFilter,
    attention,
    "look-up": lookUp,
  }).map(([name, file]) => [`visuals/${name}.json`, { visual: served(file) }]),
);
