/*
 * Export and import in the app (#352): a backup as a download or, in the desktop app, through the
 * shell's save dialog; a restore from a file; and what the server's refusals say in words.
 */
import { type Api, ApiError, type Schemas } from "../../api/client";
import type { DesktopBridge } from "../../shell/desktop";

export type Restored = Schemas["RestoreAnswer"];
export type Reset = Schemas["ResetAnswer"];

/** The largest backup the server takes (`RESTORE_LIMIT` in `routes/data.rs`), in MiB. */
export const LIMIT_MIB = 512;

/** What a backup is called when the server does not say. */
const FALLBACK_NAME = "morecode-backup.db";

/** The file name of a `Content-Disposition` (`attachment; filename="x.db"`), or the fallback. */
export function fileNameOf(header: string | null): string {
  const found = /filename="([^"]*)"/.exec(header ?? "")?.[1];
  const name = found
    ?.split(/[\\/]/)
    .pop()
    ?.replace(/[^\w.\- ]/g, "_");
  return name && !name.startsWith(".") ? name : FALLBACK_NAME;
}

/** What saving a backup came to, whichever way it was saved. */
export type Saved =
  | { readonly kind: "saved"; readonly where: string; readonly desktop: boolean }
  | { readonly kind: "cancelled" };

/** Starts a download of `blob` as `name`, as a click on a link would. */
function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // After the browser has taken the link: a revoked address cannot be downloaded.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Saves a backup: in the desktop app the shell asks for a place and writes the file; in a browser
 * it is a download of `GET /api/backup` under the server's file name. Throws a message for a person.
 */
export async function saveBackup(api: Api, desktop: DesktopBridge | null): Promise<Saved> {
  if (desktop) {
    const result = await desktop.data.saveBackup();
    if (result.ok) return { kind: "saved", where: result.path, desktop: true };
    if (result.reason === "cancelled") return { kind: "cancelled" };
    throw new Error(result.message);
  }
  const { data, response, error } = await api.client.GET("/api/backup", { parseAs: "blob" });
  if (!response.ok) {
    const { message } = (error ?? {}) as { message?: unknown };
    throw new Error(
      typeof message === "string" ? message : `The server answered ${response.status}`,
    );
  }
  const name = fileNameOf(response.headers.get("content-disposition"));
  download(data as Blob, name);
  return { kind: "saved", where: name, desktop: false };
}

/** `POST /api/restore` with `file` as it is. Throws an `ApiError`. */
export async function restoreFrom(api: Api, file: Blob): Promise<Restored> {
  const { data, error, response } = await api.client.POST("/api/restore", {
    // The file is the body as it is, not JSON; the schema calls it an array of bytes.
    body: file as unknown as number[],
    bodySerializer: (body: unknown) => body as BodyInit,
    headers: { "Content-Type": "application/vnd.sqlite3" },
  });
  if (!response.ok) {
    const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
    throw new ApiError(
      response.status,
      typeof code === "string" ? code : "http_error",
      typeof message === "string" ? message : `The server answered ${response.status}`,
    );
  }
  return data as Restored;
}

/** Whether a refusal is the server saying a run is going: wait for it, or cancel it. */
export const isRunsActive = (error: unknown): boolean =>
  error instanceof ApiError && error.code === "runs_active";

/**
 * What a refused restore or reset says, in words. `what` is the thing that was not done ("Nothing
 * was changed" is true of every refusal: the server changes nothing when it refuses).
 */
export function refusalIn(error: unknown, doing: "restore" | "reset"): string {
  if (!(error instanceof ApiError)) {
    // No answer came: the server may have done it all the same, so this cannot say it did not.
    const reason = error instanceof Error ? error.message : String(error);
    const what = doing === "restore" ? "the import" : "the reset";
    return `The server did not answer (${reason}), so MoreCode cannot tell whether ${what} was done. Look at your progress before you try again.`;
  }
  const detail = error.message;
  switch (error.code) {
    case "not_a_backup":
      return `That file is not a MoreCode backup. Nothing was changed. (${detail})`;
    case "backup_too_new":
      return `That backup was made by a newer MoreCode than this one. Update MoreCode, then import it again. Nothing was changed. (${detail})`;
    case "too_large":
      return `That file is too large for a backup: the limit is ${LIMIT_MIB} MB. Nothing was changed.`;
    case "runs_active":
      return `A run or a submit is still going. Wait for it to end, then try again; ${doing === "restore" ? "importing" : "resetting"} changes nothing while it goes.`;
    default:
      return `${detail} Nothing was changed.`;
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What a restore says it did: what came back, and where the data as it was went. */
export function restoredWords(fileName: string, answer: Restored): string {
  const rows = answer.rows;
  const had = [
    plural(rows.submissions ?? 0, "submission", "submissions"),
    plural(rows.drafts ?? 0, "draft", "drafts"),
    plural(rows.custom_cases ?? 0, "case of your own", "cases of your own"),
  ];
  const older =
    answer.from_version < answer.schema_version
      ? " It was from an older MoreCode and is now up to date."
      : "";
  return (
    `Imported ${fileName}: ${had[0]}, ${had[1]} and ${had[2]}.${older} ` +
    `Your progress as it was before is kept in ${answer.before_restore}, and Import takes that file back.`
  );
}

/** What a reset says it did, and where the backup went. */
export function resetWords(answer: Reset): string {
  const cleared = answer.cleared;
  return (
    `All progress is cleared: ${plural(cleared.submissions ?? 0, "submission", "submissions")} and ` +
    `${plural(cleared.drafts ?? 0, "draft", "drafts")} removed. Your settings stay. ` +
    `A backup of what was there is in ${answer.before_reset}, and Import takes it back.`
  );
}
