import { closeSync, openSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { keepalives } from "../src/appimage.ts";
import { type Image, image } from "./image.ts";

describe("the AppImage's keepalive descriptors", () => {
  const images: Image[] = [];
  const mount = async (writing?: string) => {
    const mounted = await image(writing);
    images.push(mounted);
    return mounted;
  };

  afterEach(() => {
    for (const mounted of images.splice(0)) mounted.remove();
  });

  it("are the reading ends of the pipes its runtime writes to, and no other's", async () => {
    const ours = await mount();
    const other = await mount("cat /dev/zero");
    expect(keepalives({ APPIMAGE: ours.exe })).toEqual([ours.fd]);
    expect(keepalives({ APPIMAGE: other.exe })).toEqual([other.fd]);
  });

  it("are not the writing end of that pipe", async () => {
    const ours = await mount();
    const writing = openSync(`/proc/${ours.writer}/fd/1`, "w");
    try {
      expect(keepalives({ APPIMAGE: ours.exe })).toEqual([ours.fd]);
    } finally {
      closeSync(writing);
    }
  });

  it("are none outside an AppImage, or when nothing runs it", async () => {
    await mount();
    expect(keepalives({})).toEqual([]);
    expect(keepalives({ APPIMAGE: "" })).toEqual([]);
    expect(keepalives({ APPIMAGE: "/nowhere/MoreCode.AppImage" })).toEqual([]);
  });
});
