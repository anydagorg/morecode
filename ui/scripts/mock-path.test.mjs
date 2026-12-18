// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { createMockApi } from "../src/api/mock.ts";

/** The bundled learning path's file. */
const file = fileURLToPath(
  new URL("../../packs/neetcode-150/roadmaps/neetcode.toml", import.meta.url),
);

test("the mock serves the bundled learning path's topics, groups and prerequisites in order", async () => {
  const bundled = readFileSync(file, "utf8")
    .split("[[topics]]")
    .slice(1)
    .map((block) => {
      const name = /^name = "(.*)"$/m.exec(block)?.[1];
      const group = /^group = "(.*)"$/m.exec(block)?.[1] ?? null;
      const after = /^after = \[(.*)\]$/m.exec(block)?.[1] ?? "";
      return { name, group, after: [...after.matchAll(/"([^"]*)"/g)].map(([, one]) => one) };
    });
  const response = await createMockApi().fetch(new Request("http://mock/api/path"));
  const { topics } = await response.json();

  expect(
    topics.map(({ name, group, builds_on }) => ({
      name,
      group,
      after: builds_on.map((one) => one.name),
    })),
  ).toEqual(bundled);
});
