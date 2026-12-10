/*
 * `npm run desktop:dev` (and `npm run smoke` in desktop/): builds the debug binary, the UI and the
 * shell, then runs the app against them, with its data in `.dev-home/`.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";

const desktop = resolve(import.meta.dirname, "..");
const root = resolve(desktop, "..");
const target = resolve(root, process.env.CARGO_TARGET_DIR ?? "target");
// rustup's default directory, for shells that do not have it on PATH.
const cargoBin = join(process.env.CARGO_HOME ?? join(homedir(), ".cargo"), "bin");
const env = { ...process.env, PATH: `${process.env.PATH}${delimiter}${cargoBin}` };

function run(command, args, cwd = root, extra = {}) {
  const done = spawnSync(command, args, { cwd, stdio: "inherit", env: { ...env, ...extra } });
  if (done.error) console.error(`${command}: ${done.error.message}`);
  if (done.status !== 0) process.exit(done.status ?? 1);
}

if (!existsSync(join(root, "runtime/python/bin/python3"))) run("scripts/fetch-runtime.sh", []);
run("cargo", ["build", "--locked", "-p", "morecode"]);
for (const dir of [join(root, "ui"), desktop]) {
  if (!existsSync(join(dir, "node_modules"))) run("npm", ["ci"], dir);
  run("npm", ["run", "build"], dir);
}

const binary = join(target, "debug/morecode");
if (process.argv.includes("--smoke")) {
  run(process.execPath, ["scripts/smoke.mjs"], desktop, { MORECODE_BIN: binary });
} else {
  const home = process.env.MORECODE_HOME || join(root, ".dev-home");
  // Downloads Electron on the first run.
  const electron = createRequire(join(desktop, "package.json"))("electron");
  // Its own Electron profile, so it runs beside an installed MoreCode.
  const args = [desktop, `--user-data-dir=${join(home, "electron")}`, ...process.argv.slice(2)];
  run(electron, args, root, {
    MORECODE_HOME: home,
    MORECODE_BIN: binary,
  });
}
