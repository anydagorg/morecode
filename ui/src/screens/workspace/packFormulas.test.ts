import remarkParse from "remark-parse";
import { parse } from "smol-toml";
import { unified } from "unified";
import { describe, expect, test } from "vitest";
import { setFormula } from "./Formula";
import { REMARK_PLUGINS } from "./Markdown";

/*
 * Every formula in the packs can be set. A formula is TeX between two pairs of dollar signs
 * (docs/architecture/content.md, "Formulas"); the app reads Markdown with the same plugins as here.
 */

/** The longest formula in a line of text, in characters of TeX: more would not fit a phone. */
const LONGEST_IN_A_LINE = 40;

type Tree = {
  type: string;
  value?: string;
  children?: Tree[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

/** What is wrong with the formulas of one text: nothing when it has none or all are fine. */
function formulaProblems(text: string): string[] {
  const tree = unified().use(remarkParse).use(REMARK_PLUGINS).parse(text) as unknown as Tree;
  const problems: string[] = [];
  const walk = (node: Tree) => {
    const display = node.type === "math";
    if (display || node.type === "inlineMath") {
      const source = node.value ?? "";
      const { start, end } = node.position ?? { start: {}, end: {} };
      const written = text.slice(start.offset, end.offset).trimEnd();
      if (display && !(written.length > 4 && written.endsWith("$$"))) {
        // A block that is not closed runs to the end of the text, and takes the rest of it.
        problems.push(`a block that is never closed: ${source.slice(0, 40)}`);
      } else if (!source.trim()) problems.push("a formula with nothing in it");
      else if (setFormula(source, display) === null) problems.push(`cannot be set: ${source}`);
      else if (!display && source.length > LONGEST_IN_A_LINE) {
        problems.push(
          `too long for a line (${source.length} characters), put it on its own: ${source}`,
        );
      }
    } else if (node.type === "text" && node.value?.includes("$$")) {
      // Two dollar signs that open or close nothing: a formula that was never closed.
      problems.push(`two dollar signs that make no formula: ${node.value}`);
    }
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree);
  return problems;
}

describe("what is checked", () => {
  test.each([
    ["text with no formula", "Costs $5 or $10, and `$$` in code."],
    ["a formula in a line", "So $$\\hat{y} = wx + b$$ it is."],
    ["a formula on lines of its own", "$$\n\\frac{TP}{TP + FP}\n$$"],
  ])("%s is fine", (_, text) => {
    expect(formulaProblems(text)).toEqual([]);
  });

  test.each([
    ["a brace left open", "$$\\frac{1}{$$", "cannot be set"],
    ["a command that does not exist", "$$\\nosuchcommand{x}$$", "cannot be set"],
    ["a block never closed", "$$\n\\frac{1}{2}\n", "never closed"],
    ["two signs and no formula", "A $$ alone", "make no formula"],
    ["a block with nothing in it", "$$\n\n$$", "nothing in it"],
    ["a long one in a line", `So $$${"a + ".repeat(20)}b$$ it is.`, "too long for a line"],
  ])("%s is found", (_, text, why) => {
    expect(formulaProblems(text).join("\n")).toContain(why);
  });
});

/** Every Markdown text and TOML file of the packs, by path, read as text. */
const files = import.meta.glob("../../../../packs/**/*.{md,toml}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/** Every text of a pack that is Markdown: a `.md` file, or each string of a `.toml` file. */
function* texts(path: string, source: string): Generator<string> {
  if (path.endsWith(".md")) return yield source;
  const strings = function* (value: unknown): Generator<string> {
    if (typeof value === "string") yield value;
    else if (value && typeof value === "object") {
      for (const one of Object.values(value)) yield* strings(one);
    }
  };
  yield* strings(parse(source));
}

test("every formula in packs/ can be set", () => {
  const found: string[] = [];
  for (const [path, source] of Object.entries(files)) {
    for (const text of texts(path, source)) {
      // Most texts have no formula: skip the parse for them.
      if (!text.includes("$$")) continue;
      for (const problem of formulaProblems(text)) {
        found.push(`${path.replace(/^(\.\.\/)+packs\//, "")}: ${problem}`);
      }
    }
  }
  expect(Object.keys(files).length).toBeGreaterThan(100);
  expect(found).toEqual([]);
});
