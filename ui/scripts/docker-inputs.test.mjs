import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { expect, it } from "vitest";

const root = join(import.meta.dirname, "../..");

/** What the UI's stage of the Dockerfile copies from the checkout. */
function copied() {
  const stage = readFileSync(join(root, "Dockerfile"), "utf8")
    .split(/^FROM /m)
    .find((text) => /^\S+ AS ui$/m.test(text));
  return [...stage.matchAll(/^COPY (.+) \S+$/gm)].flatMap(([, sources]) => sources.split(" "));
}

/** The files and globs outside `ui/` that its sources import, from the root of the checkout. */
function importedFromOutside() {
  const src = join(root, "ui/src");
  return readdirSync(src, { recursive: true })
    .filter((file) => /\.(tsx?|css)$/.test(file))
    .flatMap((file) =>
      [...readFileSync(join(src, file), "utf8").matchAll(/["'](\.\.\/[^"'\n]+)["']/g)].map(
        ([, path]) => relative(root, join(src, dirname(file), path)),
      ),
    )
    .filter((path) => !path.startsWith("ui/"));
}

it("the Docker image's UI stage has every file the UI imports from outside ui/", () => {
  const sources = copied();
  const imported = importedFromOutside();
  expect(imported.length).toBeGreaterThan(0);
  expect(
    imported.filter((path) => !sources.some((source) => path.startsWith(`${source}/`))),
  ).toEqual([]);
});
