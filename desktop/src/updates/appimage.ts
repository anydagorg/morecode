/**
 * Installing an AppImage update: the downloaded file takes the place of `$APPIMAGE`, and the
 * `morecode` link follows it (docs/architecture/updates.md, "Restart to update"). The running app
 * keeps the old file's inode, so it goes on until it relaunches.
 */
import {
  chmodSync,
  copyFileSync,
  lstatSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

/** Where the new file goes: its own name if the old name held a version, else the old name. */
export function destinationFor(current: string, downloaded: string): string {
  const name = basename(current);
  const next = basename(downloaded);
  return /\d+\.\d+\.\d+/.test(name) && name !== next ? join(dirname(current), next) : current;
}

/** Whether `link` is a symbolic link to `target`. */
function linksTo(link: string, target: string): boolean {
  try {
    return (
      lstatSync(link).isSymbolicLink() && resolve(dirname(link), readlinkSync(link)) === target
    );
  } catch {
    return false;
  }
}

/** Points `link` at `to` when it is a link to `from`; leaves any other file alone. */
export function repoint(link: string, from: string, to: string): boolean {
  if (from === to || !linksTo(link, from)) return false;
  const temporary = `${link}.${process.pid}.tmp`;
  rmSync(temporary, { force: true });
  symlinkSync(to, temporary);
  renameSync(temporary, link);
  return true;
}

/**
 * Puts `downloaded` (whose sha512 electron-updater has matched) in the place of `current`, with
 * `link` (`~/.local/bin/morecode`) following it, and returns the file to relaunch. The copy is
 * made beside the destination and renamed over it, so no one sees half a file.
 */
export function replaceAppImage(downloaded: string, current: string, link: string): string {
  const destination = destinationFor(current, downloaded);
  const temporary = join(dirname(destination), `.${basename(destination)}.part`);
  try {
    copyFileSync(downloaded, temporary);
    chmodSync(temporary, 0o755);
    renameSync(temporary, destination);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
  if (destination !== current) {
    rmSync(current, { force: true });
    repoint(link, current, destination);
  }
  return destination;
}
