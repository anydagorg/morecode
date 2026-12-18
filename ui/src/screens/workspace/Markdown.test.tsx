import { cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, expect, test } from "vitest";
import { Markdown } from "./Markdown";

/* A paragraph that starts with "**Key idea.**" is a callout (docs/design/mvp.md, "A lesson"). */

afterEach(cleanup);

const callouts = (text: string) => {
  const { container } = render(<Markdown text={text} />);
  const found = [...container.querySelectorAll(".mc-key-idea")].map((one) => one.textContent);
  cleanup();
  return found;
};

test.each([
  ["**Key idea.** Each step rules out one end.", ["Key idea. Each step rules out one end."]],
  ["Before.\n\n**Key idea.** After.", ["Key idea. After."]],
  ["- one\n\n- **Key idea.** in a loose list", ["Key idea. in a loose list"]],
])("%j is a callout", (text, expected) => {
  expect(callouts(text)).toEqual(expected);
});

test.each([
  "Key idea. Not in bold.",
  "*Key idea.* In italics.",
  "**Key ideas.** Another word.",
  "**Key idea** with no full stop.",
  "**Key idea. And more in bold.**",
  "The **Key idea.** is in the middle.",
  "## **Key idea.** in a heading",
  "`**Key idea.**` as code",
  "```\n**Key idea.** in a code block\n```",
])("%j is not a callout", (text) => {
  expect(callouts(text)).toEqual([]);
});

test("ordinary paragraphs are never callouts, wherever the words fall in them", () => {
  const words = fc.array(fc.constantFrom("key", "idea.", "Key", "idea", "**", "the", "a"), {
    maxLength: 8,
  });
  fc.assert(
    fc.property(words, words, (before, after) => {
      // The words are not the paragraph's first, so they are never its start in bold.
      const text = ["Text", ...before, "**Key idea.**", ...after].join(" ");
      expect(callouts(text)).toEqual([]);
    }),
    { numRuns: 50 },
  );
});
