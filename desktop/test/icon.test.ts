import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { windowIcon } from "../src/paths.ts";

const desktop = resolve(import.meta.dirname, "..");
// The sizes Linux desktops use: electron-builder installs each into hicolor.
const SIZES = [16, 32, 48, 64, 128, 256, 512];

/** The width and height in a PNG's IHDR chunk, which always comes first. */
function pngSize(path: string): [number, number] {
  const bytes = readFileSync(path);
  const signature = [0x89, 0x50, 0x4e, 0x47];
  expect(signature.every((byte, index) => bytes[index] === byte)).toBe(true);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe("the application icon", () => {
  it("has its source and a PNG of every size Linux desktops use", () => {
    expect(existsSync(join(desktop, "build/icon.svg"))).toBe(true);
    for (const size of SIZES) {
      const path = join(desktop, `build/icons/${size}x${size}.png`);
      expect(pngSize(path)).toEqual([size, size]);
    }
  });

  it("is the README's logo", () => {
    const svg = (path: string) => readFileSync(join(desktop, path), "utf8");
    expect(svg("../docs/assets/logo.svg")).toBe(svg("build/icon.svg"));
  });

  it("is the window's icon: the 512 px PNG in a checkout, icon.png in a package", () => {
    const checkout = windowIcon({ packaged: false, resources: "/r", app: desktop });
    expect(checkout).toBe(join(desktop, "build/icons/512x512.png"));
    expect(existsSync(checkout)).toBe(true);

    const packaged = windowIcon({ packaged: true, resources: "/opt/r", app: "/opt/r/app.asar" });
    expect(packaged).toBe("/opt/r/icon.png");
  });
});
