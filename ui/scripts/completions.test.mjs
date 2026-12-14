// @vitest-environment node
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import {
  PRELUDE_NAMES,
  PYTHON_KEYWORDS,
  STANDARD_MODULE_MEMBERS,
} from "../src/screens/workspace/autocomplete.ts";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const read = (file) => readFileSync(file, "utf8");

/**
 * What the bundled Python runs from `harness.py`'s `PRELUDE`: the names it defines, the modules it
 * imports and their public members, and Python's keywords.
 */
const SCRIPT = `
import ast, json, keyword, sys, types
tree = ast.parse(sys.stdin.read())
prelude = next(
    ast.literal_eval(node.value)
    for node in tree.body
    if isinstance(node, ast.Assign)
    and any(isinstance(t, ast.Name) and t.id == "PRELUDE" for t in node.targets)
)
namespace = {}
exec(compile(prelude, "<prelude>", "exec"), namespace)
def members(module):
    if "__all__" in module.__dict__:
        return sorted(module.__all__)
    return sorted(name for name in dir(module) if not name.startswith("_"))
modules = {
    name: members(value)
    for name, value in namespace.items()
    if isinstance(value, types.ModuleType)
}
print(json.dumps({
    "names": sorted(name for name in namespace if name != "__builtins__"),
    "modules": modules,
    "keywords": sorted(keyword.kwlist),
}))
`;

test("the completion lists are the bundled Python's prelude, modules and keywords", () => {
  const runtime = process.env.MORECODE_RUNTIME ?? path("../../runtime");
  const python = join(runtime, "python", "bin", "python3");
  if (!existsSync(python)) {
    console.warn(`skipped: no bundled Python at ${python}; run scripts/fetch-runtime.sh`);
    return;
  }
  const harness = read(path("../../crates/morecode-judge/src/harness/harness.py"));
  const output = spawnSync(python, ["-I", "-c", SCRIPT], { input: harness, encoding: "utf8" });
  expect(output.status, output.stderr).toBe(0);
  const bundled = JSON.parse(output.stdout);

  expect([...PRELUDE_NAMES].sort()).toEqual(bundled.names);
  expect([...PYTHON_KEYWORDS].sort()).toEqual(bundled.keywords);
  expect(Object.keys(STANDARD_MODULE_MEMBERS).sort()).toEqual(Object.keys(bundled.modules).sort());
  for (const [name, members] of Object.entries(STANDARD_MODULE_MEMBERS)) {
    expect([...members].sort(), name).toEqual(bundled.modules[name]);
  }
  for (const items of [PRELUDE_NAMES, PYTHON_KEYWORDS, ...Object.values(STANDARD_MODULE_MEMBERS)]) {
    expect(new Set(items).size, "duplicates").toBe(items.length);
  }
});
