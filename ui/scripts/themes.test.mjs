// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { themeVars } from "../src/theme/vars.ts";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const read = (file) => readFileSync(file, "utf8");

test("every --mc-* variable the styles use exists in every theme", () => {
  const used = new Set();
  for (const file of readdirSync(path("../src"), { recursive: true })) {
    if (!/\.(css|tsx?)$/.test(file) || file.includes(".test.") || file === "theme/vars.ts")
      continue;
    for (const [, name] of read(join(path("../src"), file)).matchAll(/var\((--mc-[\w-]+)/g)) {
      used.add(name);
    }
  }
  expect(used.size).toBeGreaterThan(0);
  for (const folder of readdirSync(path("../../themes"))) {
    const vars = themeVars(JSON.parse(read(path(`../../themes/${folder}/theme.json`))));
    expect([...used].filter((name) => !vars.has(name))).toEqual([]);
  }
});
