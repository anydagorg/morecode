/**
 * An AppImage's keepalive without FUSE: a program that writes to a pipe for as long as somebody can
 * read it, as the runtime does, and the reading end of that pipe in this process.
 */
import { execFileSync, spawn } from "node:child_process";
import {
  closeSync,
  copyFileSync,
  mkdtempSync,
  openSync,
  readlinkSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "vitest";

export interface Image {
  /** The file the writing process runs: what `$APPIMAGE` names. */
  readonly exe: string;
  readonly pipe: string;
  /** This process's reading end. */
  readonly fd: number;
  /** The writing process's pid. */
  readonly writer: number;
  /** Whether the writing process is still there: the image is still mounted. */
  mounted(): boolean;
  /** Closes every reading end made here, as the app's end does. */
  release(): void;
  /** Ends it all. */
  remove(): void;
}

const link = (path: string) => {
  try {
    return readlinkSync(path);
  } catch {
    return "";
  }
};

export async function image(): Promise<Image> {
  // A copy of its own, so that no two images are the same file, even where `yes` is one name of a
  // program with many.
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "morecode-image-")));
  const file = join(folder, "yes");
  copyFileSync(
    execFileSync("/bin/sh", ["-c", "command -v yes"], { encoding: "utf8" }).trim(),
    file,
  );
  // `sleep` holds the reading end until this process has opened its own.
  const script = 'exec sleep 60 < <(echo $BASHPID >&2; exec "$0" 2>/dev/null)';
  const holder = spawn("/bin/bash", ["-c", script, file], { stdio: ["ignore", "ignore", "pipe"] });
  const writer = await new Promise<number>((done) =>
    holder.stderr.once("data", (said) => done(Number(said))),
  );
  const exe = () => link(`/proc/${writer}/exe`);
  await expect.poll(() => link(`/proc/${holder.pid}/fd/0`)).toMatch(/^pipe:/);
  await expect.poll(exe).toBe(file);
  const fd = openSync(`/proc/${holder.pid}/fd/0`, "r");
  let open = true;
  const release = () => {
    if (!open) return;
    open = false;
    closeSync(fd);
    holder.kill("SIGKILL");
  };
  return {
    exe: file,
    pipe: link(`/proc/self/fd/${fd}`),
    fd,
    writer,
    mounted: () => exe() === file,
    release,
    remove() {
      release();
      try {
        process.kill(writer, "SIGKILL");
      } catch {
        // It ended when its last reader did.
      }
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
