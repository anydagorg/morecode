// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { hasTopicIcon, TOPIC_ICON_NAMES, TopicIcon } from "../src/topics/TopicIcon.tsx";

/** `packs/neetcode-150/roadmaps/neetcode.toml`: the bundled learning path's topics, in order. */
const pathFile = fileURLToPath(
  new URL("../../packs/neetcode-150/roadmaps/neetcode.toml", import.meta.url),
);
const bundledTopics = readFileSync(pathFile, "utf8")
  .split("[[topics]]")
  .slice(1)
  .map((block) => /^name = "(.*)"$/m.exec(block)?.[1] ?? "");

const drawing = (topic) => renderToStaticMarkup(createElement(TopicIcon, { topic }));

test("every topic of the bundled learning path has a drawing of its own", () => {
  expect(bundledTopics.length).toBeGreaterThan(0);
  for (const topic of bundledTopics) expect(hasTopicIcon(topic), topic).toBe(true);
  const drawings = bundledTopics.map(drawing);
  expect(new Set(drawings).size).toBe(drawings.length);
  // No name is drawn twice, and the open frame is not one of them.
  expect(new Set(TOPIC_ICON_NAMES).size).toBe(TOPIC_ICON_NAMES.length);
  expect(drawings).not.toContain(drawing("A user's own topic"));
});
