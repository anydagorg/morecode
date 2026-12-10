/**
 * An AppImage's keepalive without FUSE: a program that writes to a pipe for as long as somebody can
 * read it, as the runtime does, and the reading end of that pipe in this process.
 */
import { spawn } from "node:child_process";
import { closeSync, openSync, readlinkSync } from "node:fs";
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

export async function image(writing = "yes"): Promise<Image> {
  // `sleep` holds the reading end until this process has opened its own.
  const holder = spawn(
    "/bin/bash",
    ["-c", `exec sleep 60 < <(echo $BASHPID >&2; exec ${writing} 2>/dev/null)`],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const writer = await new Promise<number>((done) =>
    holder.stderr.once("data", (said) => done(Number(said))),
  );
  const exe = () => link(`/proc/${writer}/exe`);
  await expect.poll(() => link(`/proc/${holder.pid}/fd/0`)).toMatch(/^pipe:/);
  await expect.poll(exe).not.toMatch(/\/bash$/);
  const running = exe();
  const fd = openSync(`/proc/${holder.pid}/fd/0`, "r");
  let open = true;
  const release = () => {
    if (!open) return;
    open = false;
    closeSync(fd);
    holder.kill("SIGKILL");
  };
  return {
    exe: running,
    pipe: link(`/proc/self/fd/${fd}`),
    fd,
    writer,
    mounted: () => exe() === running,
    release,
    remove() {
      release();
      try {
        process.kill(writer, "SIGKILL");
      } catch {
        // It ended when its last reader did.
      }
    },
  };
}
