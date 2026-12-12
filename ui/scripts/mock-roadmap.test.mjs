// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { createMockApi } from "../src/api/mock.ts";

const file = fileURLToPath(
  new URL("../../packs/neetcode-150/roadmaps/neetcode.toml", import.meta.url),
);

test("the mock serves the bundled NeetCode roadmap's topics and prerequisites", async () => {
  const bundled = readFileSync(file, "utf8")
    .split("[[topics]]")
    .slice(1)
    .map((block) => {
      const name = /^name = "(.*)"$/m.exec(block)?.[1];
      const after = /^after = \[(.*)\]$/m.exec(block)?.[1] ?? "";
      return { name, after: [...after.matchAll(/"([^"]*)"/g)].map(([, one]) => one) };
    });
  const response = await createMockApi().fetch(new Request("http://mock/api/roadmaps/neetcode"));
  const { topics, edges } = await response.json();

  expect(topics.map((topic) => topic.name).sort()).toEqual(bundled.map((t) => t.name).sort());
  expect(edges).toEqual(
    bundled.flatMap(({ name, after }) => after.map((from) => ({ from, to: name }))),
  );
});
