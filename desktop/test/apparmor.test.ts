import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The .deb's AppArmor profiles (#233): the app's and the server's, each allowing user namespaces
// to one root-owned path and nothing else.
const desktop = join(import.meta.dirname, "..");
const builder = readFileSync(join(desktop, "electron-builder.yml"), "utf8");

/** The template as electron-builder fills it in: `${name}` from the app's names. */
function profile(): string {
  const names: Record<string, string> = {
    executable: "morecode-desktop",
    sanitizedProductName: "MoreCode",
  };
  const template = readFileSync(join(desktop, "packaging/apparmor-profile.tpl"), "utf8");
  return template.replace(/\${([a-zA-Z]+)}/g, (_, name: string) => {
    const value = names[name];
    if (value === undefined) throw new Error(`no macro ${name}`);
    return value;
  });
}

/** Each `profile NAME PATH flags=(…) { … }`, with its rules but no comment or blank line. */
function profiles(text: string) {
  const found = [...text.matchAll(/^profile (\S+) (\S+) flags=\(([^)]*)\) \{\n([\s\S]*?)^\}/gm)];
  return found.map(([, name = "", path = "", flags = "", body = ""]) => ({
    name: name.replaceAll('"', ""),
    path: path.replaceAll('"', ""),
    flags,
    rules: body
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#")),
  }));
}

describe("the .deb's AppArmor profiles", () => {
  it("are the .deb's, not electron-builder's default", () => {
    expect(builder).toMatch(
      /^deb:\n(?: {2}.*\n|\s*\n)*? {2}appArmorProfile: packaging\/apparmor-profile\.tpl$/m,
    );
  });

  it("allow user namespaces to the app and to the server it bundles, and nothing more", () => {
    const text = profile();
    expect(text).toMatch(/^abi <abi\/4\.0>,$/m);
    expect(profiles(text)).toEqual([
      {
        name: "morecode-desktop",
        path: "/opt/MoreCode/morecode-desktop",
        flags: "unconfined",
        rules: ["userns,", "include if exists <local/morecode-desktop>"],
      },
      {
        name: "morecode-server",
        path: "/opt/MoreCode/resources/morecode",
        flags: "unconfined",
        rules: ["userns,", "include if exists <local/morecode-server>"],
      },
    ]);
    // A glob would let a program the user put there have them too.
    for (const { path } of profiles(text)) expect(path).not.toMatch(/[*?[{]/);
  });

  it("name the server where the packages put it", () => {
    // extraResources copies the binary to resources/morecode, and the .deb installs to /opt/MoreCode.
    expect(builder).toMatch(/- from: \$\{env\.MORECODE_PACKAGE_BIN\}\n\s+to: morecode\n/);
    expect(builder).toMatch(/^productName: MoreCode$/m);
    expect(builder).toMatch(/^ {2}executableName: morecode-desktop$/m);
  });

  it("have no line that AppArmor would read as an old-style #include", () => {
    expect(profile()).not.toMatch(/^\s*#include/m);
  });
});
