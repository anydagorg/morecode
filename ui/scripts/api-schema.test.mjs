// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { specHash } from "../codegen/spec-hash.mjs";

const read = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");

test("the generated API types match docs/api/openapi.json (else: npm run gen:api)", () => {
  const generated = /spec-sha256: (\w+)/.exec(read("../src/api/schema.d.ts"))?.[1];
  expect(generated).toBe(specHash(read("../../docs/api/openapi.json")));
});
