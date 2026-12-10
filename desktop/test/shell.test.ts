/** The small decisions: where things are, which links leave, and the status page. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { APP_URL, isApp, isExternal } from "../src/links.ts";
import { dataDir, serverBinary } from "../src/paths.ts";
import { RETRY_URL, statusPage } from "../src/status-page.ts";

describe("the data directory", () => {
  // The same rules as `DataDir::resolve` in crates/morecode-core.
  it("follows the server's order", () => {
    const all = { MORECODE_HOME: "/m", XDG_DATA_HOME: "/x", HOME: "/h" };
    expect(dataDir(all)).toBe("/m");
    expect(dataDir({ ...all, MORECODE_HOME: "" })).toBe("/x/morecode");
    expect(dataDir({ XDG_DATA_HOME: "relative", HOME: "/h" })).toBe("/h/.local/share/morecode");
  });

  it("refuses what the server refuses", () => {
    expect(() => dataDir({ MORECODE_HOME: "here", HOME: "/h" })).toThrow("absolute");
    expect(() => dataDir({})).toThrow("MORECODE_HOME");
  });
});

describe("the binary", () => {
  const install = { packaged: false, resources: "/opt/MoreCode/resources", app: "/src/desktop" };

  it("is the debug build in a checkout and the bundled one in a package", () => {
    expect(serverBinary({}, install)).toBe("/src/target/debug/morecode");
    expect(serverBinary({}, { ...install, packaged: true })).toBe(
      "/opt/MoreCode/resources/morecode",
    );
    expect(serverBinary({ MORECODE_BIN: "/b" }, install)).toBe("/b");
  });
});

describe("links", () => {
  it("keeps the app's own and sends web pages to the browser", () => {
    expect(isApp(`${APP_URL}#/problems/two-sum`)).toBe(true);
    expect(isApp("morecode://elsewhere/")).toBe(false);
    for (const url of ["https://youtu.be/x", "http://example.com", "mailto:a@example.com"]) {
      expect(isExternal(url)).toBe(true);
      expect(isApp(url)).toBe(false);
    }
  });

  it("hands nothing else to the system", () => {
    for (const url of ["file:///etc/passwd", "javascript:alert(1)", "smb://x/y", "nonsense", ""]) {
      expect(isExternal(url)).toBe(false);
    }
  });
});

describe("the status page", () => {
  const html = (url: string) => decodeURIComponent(url.slice(url.indexOf(",") + 1));

  it("offers another try only when asked to", () => {
    expect(html(statusPage({ title: "t", message: "m", retry: true }))).toContain(RETRY_URL);
    expect(html(statusPage({ title: "t", message: "m", retry: false }))).not.toContain(RETRY_URL);
  });

  it("shows a server's words as words", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme" }), (said) => {
        const page = html(statusPage({ title: "t", message: `<img>${said}`, retry: false }));
        expect(page).not.toContain("<img>");
        expect(page.match(/<\/p>/g)).toHaveLength(1);
      }),
    );
  });
});
