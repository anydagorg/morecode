/**
 * What keeps an AppImage mounted. Its runtime serves the image from a process of its own, which
 * holds the writing end of a pipe and unmounts once nobody has the reading end open. The app is
 * given that reading end as a descriptor, at whatever number was free.
 */
import { readdirSync, readFileSync, readlinkSync, realpathSync } from "node:fs";

/** The access modes of `open(2)`, in the low bits of the flags. */
const READ = 0;
const WRITE = 1;

function link(path: string): string | null {
  try {
    return readlinkSync(path);
  } catch {
    return null;
  }
}

function access(pid: string, fd: string): number | null {
  try {
    const flags = /^flags:\s*([0-7]+)/m.exec(readFileSync(`/proc/${pid}/fdinfo/${fd}`, "utf8"));
    return flags?.[1] ? Number.parseInt(flags[1], 8) & 3 : null;
  } catch {
    return null;
  }
}

/** The pipes that `pid` has open for `mode`, each with its descriptor. */
function pipes(pid: string, mode: number): { pipe: string; fd: number }[] {
  let fds: string[];
  try {
    fds = readdirSync(`/proc/${pid}/fd`);
  } catch {
    return []; // Another user's process, or one that has ended.
  }
  return fds.flatMap((fd) => {
    const pipe = link(`/proc/${pid}/fd/${fd}`);
    return pipe?.startsWith("pipe:") && access(pid, fd) === mode ? [{ pipe, fd: Number(fd) }] : [];
  });
}

function resolved(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/**
 * This process's descriptors that keep the AppImage of `$APPIMAGE` mounted: the reading ends,
 * above the standard three, of pipes that a process running that file writes to. Neither a number
 * nor "any pipe" would do: Chromium has descriptors of its own, and the app may have inherited the
 * keepalive of another AppImage (a terminal's, say). None outside an AppImage, and none when it was
 * extracted rather than mounted.
 */
export function keepalives(env: Readonly<Record<string, string | undefined>>): number[] {
  if (!env.APPIMAGE) return [];
  const read = pipes("self", READ).filter(({ fd }) => fd > 2);
  if (read.length === 0) return [];
  const image = resolved(env.APPIMAGE);
  // The file may have been replaced under the app, by an update.
  const running = [image, `${image} (deleted)`];
  const written = new Set(
    readdirSync("/proc")
      .filter((pid) => /^\d+$/.test(pid) && running.includes(link(`/proc/${pid}/exe`) ?? ""))
      .flatMap((pid) => pipes(pid, WRITE).map(({ pipe }) => pipe)),
  );
  return read.filter(({ pipe }) => written.has(pipe)).map(({ fd }) => fd);
}
