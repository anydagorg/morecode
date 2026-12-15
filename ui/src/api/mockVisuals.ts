/* The visuals of the fixture pack, as the server gives them. */
import commonLetters from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/common-letters.json";
import fewestCoins from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/fewest-coins.json";
import fewestSteps from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/fewest-steps.json";
import longestWindow from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/longest-window.json";
import repeatedCalls from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/repeated-calls.json";
import reverseList from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/reverse-list.json";
import treeHeight from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/tree-height.json";
import twoWindows from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/two-windows.json";
import upAndDown from "../../../crates/morecode-judge/tests/fixtures/example/wiki/visuals/up-and-down.json";
import cacheRead from "../../../testdata/dev-packs/system-design/wiki/visuals/cache-read.json";
import type { Schemas } from "./client";

type Picture = Schemas["Picture"];

/** What a pack may leave out, and the server puts in. */
const DEFAULTS: { [K in Picture["kind"]]: Partial<Extract<Picture, { kind: K }>> } = {
  array: { pointers: {}, marks: {} },
  row: { marks: {}, arrows: [] },
  table: { marks: {}, arrows: [] },
  graph: { directed: false, marks: {}, labels: {} },
};

interface Written {
  steps?: { picture: { kind: string } }[];
  columns?: { pictures: { kind: string }[] }[];
}

const picture = (one: { kind: string }) => ({ ...DEFAULTS[one.kind as Picture["kind"]], ...one });

/** A visual of a pack's file as the server gives it. */
export const served = (file: Written) =>
  (file.steps
    ? {
        ...file,
        steps: file.steps.map((step) => ({ facts: [], ...step, picture: picture(step.picture) })),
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
    "cache-read": cacheRead,
  }).map(([name, file]) => [`visuals/${name}.json`, { visual: served(file) }]),
);
