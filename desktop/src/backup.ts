/**
 * Saving a backup from the desktop app: the server's `GET /api/backup`, a save dialog to choose
 * where it goes, and the file written there. The page asks through the bridge
 * (`window.morecodeDesktop.data.saveBackup`); the bytes never pass through it, and the token never
 * leaves this process. Electron's dialog and the disk are passed in, so this is tested without them.
 */
import { basename } from "node:path";
import { IPC, type SaveBackupResult } from "./bridge.ts";
import { type ServerInfo, serverUrl } from "./server.ts";
import { answerer, type Contents, type Handlers } from "./updates/ipc.ts";

export interface BackupPort {
  /** The server now, or null while there is none. */
  server(): ServerInfo | null;
  /** The save dialog, with a file name to suggest: the path chosen, or null for none. */
  choose(suggested: string): Promise<string | null>;
  write(path: string, bytes: Uint8Array): Promise<void>;
  send?: typeof fetch;
}

/** What a backup is called when the server does not say: `morecode-backup.db`. */
export const FALLBACK_NAME = "morecode-backup.db";

/**
 * The file name in a `Content-Disposition` header (`attachment; filename="morecode-backup-2026-12-18.db"`),
 * cut to its last part and to characters a file name can hold on every system, or `FALLBACK_NAME`.
 */
export function backupName(header: string | null): string {
  const found = /filename="([^"]*)"/.exec(header ?? "")?.[1];
  const name = found ? basename(found).replace(/[^\w.\- ]/g, "_") : "";
  return name.length > 0 && !name.startsWith(".") ? name : FALLBACK_NAME;
}

const failed = (message: string): SaveBackupResult => ({ ok: false, reason: "failed", message });

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The server's own words for a refusal, or the status. */
async function refusal(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === "string") return body.message;
  } catch {
    // Not JSON: the status says it.
  }
  return `the server answered ${response.status}`;
}

export async function saveBackup(port: BackupPort): Promise<SaveBackupResult> {
  const server = port.server();
  if (!server) return failed("MoreCode is reconnecting to its server.");
  let response: Response;
  try {
    response = await (port.send ?? fetch)(`${serverUrl(server)}/api/backup`, {
      headers: { authorization: `Bearer ${server.token}` },
    });
  } catch (error) {
    return failed(`The server could not be reached: ${messageOf(error)}`);
  }
  if (!response.ok) return failed(await refusal(response));
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    return failed(`The backup did not arrive whole: ${messageOf(error)}`);
  }
  const path = await port.choose(backupName(response.headers.get("content-disposition")));
  if (path === null) return { ok: false, reason: "cancelled" };
  try {
    await port.write(path, bytes);
  } catch (error) {
    return failed(`The file could not be written: ${messageOf(error)}`);
  }
  return { ok: true, path };
}

/** Answers the page's `saveBackup`, to the app's own window only. */
export function serveBackup(
  ipc: Handlers,
  port: BackupPort,
  contents: () => Contents | null,
): void {
  answerer(ipc, contents)(IPC.saveBackup, 0, () => saveBackup(port));
}
