/*
 * `npm run package`: builds the UI, the release binary and the shell, then the .deb and the AppImage
 * of this machine's architecture, in out/. Extra arguments go to electron-builder.
 *
 * The packages run where the binary does, so build them on the oldest distribution they are for.
 * MORECODE_PACKAGE_BIN names a release binary built elsewhere, which is then not built here.
 * MORECODE_PACKAGE_VERSION builds the app under another version into out/<version>/, beside the
 * packages, which are left alone: the update smoke test's newer version (update-smoke.sh).
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join, relative, resolve } from "node:path";

const desktop = resolve(import.meta.dirname, "..");
const root = resolve(desktop, "..");
// rustup's default directory, for shells that do not have it on PATH.
const cargoBin = join(process.env.CARGO_HOME ?? join(homedir(), ".cargo"), "bin");
const env = { ...process.env, PATH: `${process.env.PATH}${delimiter}${cargoBin}` };

function run(command, args, cwd = root, extra = {}) {
  const done = spawnSync(command, args, { cwd, stdio: "inherit", env: { ...env, ...extra } });
  if (done.error) console.error(`${command}: ${done.error.message}`);
  if (done.status !== 0) process.exit(done.status ?? 1);
}

// Leaves a runtime that already matches runtime.lock alone.
run("scripts/fetch-runtime.sh", []);

for (const dir of [join(root, "ui"), desktop]) {
  if (!existsSync(join(dir, "node_modules"))) run("npm", ["ci"], dir);
}

const version = process.env.MORECODE_PACKAGE_VERSION;
if (version && !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`package: MORECODE_PACKAGE_VERSION is not a version: ${version}`);
  process.exit(1);
}
const output = version ? `out/${version}` : "out";
const out = join(desktop, output);

let binary = process.env.MORECODE_PACKAGE_BIN;
if (!binary) {
  // The UI first: a release build embeds it.
  run("npm", ["run", "build"], join(root, "ui"));
  run("cargo", ["build", "--release", "--locked", "-p", "morecode"]);
  binary = join(resolve(root, process.env.CARGO_TARGET_DIR ?? "target"), "release/morecode");
}

// Nothing left of an earlier build gets into this one.
rmSync(join(desktop, "dist"), { recursive: true, force: true });
rmSync(out, { recursive: true, force: true });
run("npm", ["run", "build"], desktop);

function electronBuilder(...args) {
  run(
    "npx",
    [
      "electron-builder",
      "--linux",
      ...args,
      "--publish",
      "never",
      ...(version
        ? [`-c.directories.output=${output}`, `-c.extraMetadata.version=${version}`]
        : []),
      ...process.argv.slice(2),
    ],
    desktop,
    {
      // electron-builder reads it as a path from desktop/, even when it starts with `/`.
      MORECODE_PACKAGE_BIN: relative(desktop, resolve(root, binary)),
    },
  );
}

electronBuilder("deb");

// A source that electron-builder cannot find is only a warning to it.
const unpacked = readdirSync(out).filter((name) => /^linux.*unpacked$/.test(name));
const parts = [
  "morecode",
  "runtime/python/bin/python3",
  "runtime/ruff/ruff",
  ...readdirSync(join(root, "packs"), { withFileTypes: true })
    .filter((pack) => pack.isDirectory())
    .map((pack) => `packs/${pack.name}/pack.toml`),
  "icon.png",
];
const missing = unpacked.flatMap((dir) =>
  parts.map((part) => join(out, dir, "resources", part)).filter((path) => !existsSync(path)),
);
if (unpacked.length === 0 || missing.length > 0) {
  console.error(`package: incomplete packages, missing: ${missing.join(", ") || "everything"}`);
  process.exit(1);
}

// The AppImage is the same app but for its launcher, which makes it the CLI too. The .deb is built
// first, without it: its AppArmor profile is for the Electron binary at morecode-desktop.
const app = join(out, unpacked[0]);
renameSync(join(app, "morecode-desktop"), join(app, "morecode-desktop.bin"));
copyFileSync(join(desktop, "packaging/appimage-launcher.sh"), join(app, "morecode-desktop"));
electronBuilder("AppImage", "--prepackaged", app);
