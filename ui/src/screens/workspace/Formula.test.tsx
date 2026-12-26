import { cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, expect, test, vi } from "vitest";
import { Markdown } from "./Markdown";

/* A formula is TeX between two pairs of dollar signs. One dollar sign stays a dollar sign. */

afterEach(cleanup);

const shown = (text: string) => render(<Markdown text={text} />).container;

test("a formula in a line stays in the line, set as MathML", () => {
  const page = shown("The model predicts $$\\hat{y} = wx + b$$ for a feature.");
  const paragraph = page.querySelector("p");
  expect(paragraph?.querySelectorAll("math")).toHaveLength(1);
  expect(paragraph?.querySelector("span.mc-math > math")).not.toBeNull();
  expect(paragraph?.querySelector("math")?.getAttribute("display")).toBeNull();
  expect(paragraph?.textContent).toContain("for a feature.");
  expect(page.querySelector("code, pre")).toBeNull();
});

test("a formula between two lines of dollar signs is a block of its own", () => {
  const page = shown("Before.\n\n$$\n\\frac{TP}{TP + FP}\n$$\n\nAfter.");
  const block = page.querySelector("div.mc-math.mc-math-display");
  expect(block?.querySelector("math")?.getAttribute("display")).toBe("block");
  expect(page.querySelector("pre")).toBeNull();
  expect([...page.querySelectorAll("p")].map((one) => one.textContent)).toEqual([
    "Before.",
    "After.",
  ]);
});

test.each([
  ["a sum and a hat", "\\mathrm{MSE} = \\frac{1}{n}\\sum_{i=1}^{n}(y_i - \\hat{y}_i)^2"],
  ["letters written as themselves", "ŷ = wx + b,  w ← w − η∇L,  λ‖w‖²"],
  ["a root and a transpose", "\\mathrm{softmax}\\left(\\frac{QK^{\\top}}{\\sqrt{d_k}}\\right)V"],
])("%s is set", (_, source) => {
  const page = shown(`$$\n${source}\n$$`);
  expect(page.querySelector("math")).not.toBeNull();
  expect(page.querySelector(".mc-math-error")).toBeNull();
});

test("one dollar sign is a dollar sign, however many there are", () => {
  const text =
    "At $0.02 a GB, 1,000 TB cost $20,000 a day. A plan of $5 or $10, $ alone, and $x$ too.";
  const page = shown(text);
  expect(page.querySelector("math, .mc-math")).toBeNull();
  expect(page.textContent).toBe(text);
});

test("what is in code is never a formula", () => {
  const page = shown('A `$$x$$` in a line.\n\n```python\nnode["$"] = "$$"\n$$\nx\n$$\n```');
  expect(page.querySelector("math, .mc-math")).toBeNull();
  expect(page.querySelector("pre code")?.textContent).toContain('node["$"] = "$$"');
  expect(page.querySelector("p code")?.textContent).toBe("$$x$$");
});

test("a formula that cannot be set shows what was written", () => {
  const page = shown("A broken one: $$\\frac{1}{$$ in a line.");
  expect(page.querySelector("math")).toBeNull();
  expect(page.querySelector(".mc-math-error code")?.textContent).toBe("\\frac{1}{");
});

test("a formula cannot bring a link, a script or an image", () => {
  for (const source of [
    "\\href{https://example.com}{x}",
    "\\includegraphics{a.png}",
    "\\url{https://example.com}",
  ]) {
    const page = shown(`$$${source}$$`);
    expect(page.querySelector("a, img, script, [href], [src]")).toBeNull();
  }
});

test("setting a formula fetches nothing", () => {
  const fetching = vi.spyOn(globalThis, "fetch");
  shown("In a line $$x^2$$.\n\n$$\n\\sqrt{d_k}\n$$");
  expect(fetching).not.toHaveBeenCalled();
  fetching.mockRestore();
});

test("a formula in a table, a list and a fold stays there", () => {
  const page = shown(
    "| a | b |\n|---|---|\n| $$x_i$$ | $$\\bar{x}$$ |\n\n- item $$y$$\n\n> **More detail.**\n>\n> $$\n> z\n> $$",
  );
  expect(page.querySelectorAll("td math")).toHaveLength(2);
  expect(page.querySelectorAll("li math")).toHaveLength(1);
  expect(page.querySelectorAll("details.mc-more math")).toHaveLength(1);
});

test("text without two dollar signs in a row never has a formula in it", () => {
  const pieces = fc.constantFrom(
    "$",
    "5",
    " ",
    "x",
    "`",
    "\\",
    "{",
    "}",
    "\n",
    "costs ",
    "- ",
    "# ",
  );
  fc.assert(
    fc.property(fc.array(pieces, { maxLength: 30 }), (parts) => {
      const text = parts.join("").replaceAll("$$", "$ $");
      const page = shown(text);
      expect(page.querySelector("math, .mc-math, .mc-math-error")).toBeNull();
      cleanup();
    }),
    { numRuns: 100 },
  );
});
