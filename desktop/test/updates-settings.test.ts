/** The update settings in `updates.json`, and the AppImage's swap on Restart to update. */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { destinationFor, replaceAppImage, repoint } from "../src/updates/appimage.ts";
import {
  DEFAULTS,
  effective,
  parseSettings,
  readStored,
  withChange,
  writeSettings,
} from "../src/updates/settings.ts";

const dirs: string[] = [];
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), "morecode-updates-"));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("the settings file", () => {
  it("is on, Stable, when it is missing", () => {
    expect(readStored(join(scratch(), "updates.json"))).toEqual(DEFAULTS);
    expect(DEFAULTS).toEqual({ enabled: true, channel: "stable" });
  });

  it("is the defaults when it is corrupt or not an object", () => {
    for (const text of ["", "{", "null", "[]", '"on"', "42", "\u0000"]) {
      expect(parseSettings(text), text).toEqual(DEFAULTS);
    }
  });

  it("takes the default for a value of the wrong type, and keeps the other", () => {
    expect(parseSettings('{"enabled":"no","channel":"nightly"}')).toEqual({
      enabled: true,
      channel: "nightly",
    });
    expect(parseSettings('{"enabled":false,"channel":"beta"}')).toEqual({
      enabled: false,
      channel: "stable",
    });
    expect(parseSettings('{"enabled":false,"extra":1}')).toEqual({
      enabled: false,
      channel: "stable",
    });
  });

  it("reads anything as settings of the right types", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        const { enabled, channel } = parseSettings(text);
        expect(typeof enabled).toBe("boolean");
        expect(["stable", "nightly"]).toContain(channel);
      }),
    );
  });

  it("is written whole, and read back", () => {
    const file = join(scratch(), "profile/updates.json");
    writeSettings(file, { enabled: false, channel: "nightly" });
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ enabled: false, channel: "nightly" });
    expect(readStored(file)).toEqual({ enabled: false, channel: "nightly" });
    // No temporary file is left beside it.
    expect(readdirSync(join(file, ".."))).toEqual(["updates.json"]);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it("is held off by MORECODE_UPDATES=off, whatever it says", () => {
    const on = { enabled: true, channel: "nightly" } as const;
    expect(effective(on, { MORECODE_UPDATES: "off" })).toEqual({
      enabled: false,
      channel: "nightly",
      forcedOff: true,
    });
    expect(effective(on, {})).toEqual({ ...on, forcedOff: false });
    expect(effective(on, { MORECODE_UPDATES: "on" })).toEqual({ ...on, forcedOff: false });
  });

  it("keeps the toggle as it is while held off, and still takes the channel", () => {
    const off = { MORECODE_UPDATES: "off" };
    expect(withChange(DEFAULTS, { enabled: false, channel: "nightly" }, off)).toEqual({
      enabled: true,
      channel: "nightly",
    });
    expect(withChange(DEFAULTS, { enabled: false }, {})).toEqual({
      enabled: false,
      channel: "stable",
    });
    expect(withChange(DEFAULTS, {}, {})).toEqual(DEFAULTS);
  });
});

describe("installing an AppImage", () => {
  const download = (dir: string, version: string) => {
    const file = join(dir, "cache/pending", `MoreCode-${version}-x86_64.AppImage`);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, `#!/bin/sh\necho ${version}\n`);
    return file;
  };

  it("takes the new name when the old one held a version, and keeps a name that did not", () => {
    const update = "/c/MoreCode-0.2.1-x86_64.AppImage";
    expect(destinationFor("/a/MoreCode-0.2.0-x86_64.AppImage", update)).toBe(
      "/a/MoreCode-0.2.1-x86_64.AppImage",
    );
    expect(destinationFor("/a/MoreCode.AppImage", update)).toBe("/a/MoreCode.AppImage");
    expect(destinationFor("/a/MoreCode-0.2.1-x86_64.AppImage", update)).toBe(
      "/a/MoreCode-0.2.1-x86_64.AppImage",
    );
  });

  it("replaces the file, removes the old name and points the morecode link at it", () => {
    const dir = scratch();
    const apps = join(dir, "Apps");
    mkdirSync(apps);
    const old = join(apps, "MoreCode-0.2.0-x86_64.AppImage");
    writeFileSync(old, "old", { mode: 0o755 });
    const link = join(dir, "bin/morecode");
    mkdirSync(join(dir, "bin"));
    symlinkSync(old, link);

    const into = replaceAppImage(download(dir, "0.2.1"), old, link);
    expect(into).toBe(join(apps, "MoreCode-0.2.1-x86_64.AppImage"));
    expect(readFileSync(into, "utf8")).toContain("0.2.1");
    expect(statSync(into).mode & 0o777).toBe(0o755);
    expect(existsSync(old)).toBe(false);
    expect(readlinkSync(link)).toBe(into);
    expect(readdirSync(apps)).toEqual(["MoreCode-0.2.1-x86_64.AppImage"]);
  });

  it("keeps a name with no version, and the link that points at it", () => {
    const dir = scratch();
    const old = join(dir, "MoreCode.AppImage");
    writeFileSync(old, "old", { mode: 0o755 });
    const link = join(dir, "morecode");
    symlinkSync("MoreCode.AppImage", link);
    expect(replaceAppImage(download(dir, "0.2.1"), old, link)).toBe(old);
    expect(readFileSync(old, "utf8")).toContain("0.2.1");
    expect(readlinkSync(link)).toBe("MoreCode.AppImage");
  });

  it("leaves a morecode that is not a link to the old file alone", () => {
    const dir = scratch();
    const old = join(dir, "MoreCode-0.2.0-x86_64.AppImage");
    writeFileSync(old, "old");
    const elsewhere = join(dir, "MoreCode-0.1.1-x86_64.AppImage");
    writeFileSync(elsewhere, "other");
    const link = join(dir, "morecode");
    symlinkSync(elsewhere, link);
    const plain = join(dir, "morecode-script");
    writeFileSync(plain, "#!/bin/sh\n");

    const into = replaceAppImage(download(dir, "0.2.1"), old, link);
    expect(readlinkSync(link)).toBe(elsewhere);
    expect(repoint(plain, old, into)).toBe(false);
    expect(readFileSync(plain, "utf8")).toBe("#!/bin/sh\n");
    expect(repoint(join(dir, "missing"), old, into)).toBe(false);
  });

  it("leaves the old file in place when the copy fails", () => {
    const dir = scratch();
    const old = join(dir, "MoreCode-0.2.0-x86_64.AppImage");
    writeFileSync(old, "old");
    expect(() => replaceAppImage(join(dir, "gone.AppImage"), old, join(dir, "morecode"))).toThrow();
    expect(readFileSync(old, "utf8")).toBe("old");
    expect(readdirSync(dir)).toEqual(["MoreCode-0.2.0-x86_64.AppImage"]);
  });
});
