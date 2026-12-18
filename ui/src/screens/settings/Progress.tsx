import { useId, useRef, useState } from "react";
import { type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { useDataChange } from "../../shell/dataChange";
import { useDesktop } from "../../shell/desktop";
import {
  isRunsActive,
  LIMIT_MIB,
  type Restored,
  refusalIn,
  resetWords,
  restoredWords,
  restoreFrom,
  saveBackup,
} from "./backup";
import { Confirm } from "./Confirm";
import { Row, Section } from "./parts";

/** What the last thing done here came to, shown under the rows until the next. */
export interface Outcome {
  readonly tone: "done" | "failed";
  readonly text: string;
}

/** The word that must be typed to reset (the server asks for it too). */
const RESET = "RESET";

const mebibytes = (bytes: number) => bytes / (1024 * 1024);

/** `3.4 MB` or `820 KB`. */
function sizeOf(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${mebibytes(bytes).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Your progress: Export (a backup, saved to a file), Import (a restore from one) and Reset all
 * progress. Importing and resetting each ask first, and once the server has changed they bring the
 * UI into line with it (`useDataChange`). What each came to is reported to `onOutcome`, which the
 * page keeps, as this section starts again with the data.
 */
export function Progress({
  dataDir,
  inContainer,
  outcome,
  onOutcome,
}: {
  /** Where the server keeps the data, once known. */
  dataDir: string | null;
  inContainer: boolean;
  outcome: Outcome | null;
  onOutcome: (outcome: Outcome | null) => void;
}) {
  const api = useApi();
  const desktop = useDesktop();
  const change = useDataChange();
  const picker = useRef<HTMLInputElement>(null);
  const typed = useId();
  const [saving, setSaving] = useState(false);
  /** The file picked, waiting for the question to be answered. */
  const [file, setFile] = useState<File | null>(null);
  const [resetting, setResetting] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  /** Why the question's action did not go through, shown in the dialog while a retry makes sense. */
  const [waiting, setWaiting] = useState<string | null>(null);

  const close = () => {
    setFile(null);
    setResetting(false);
    setWord("");
    setWaiting(null);
  };

  const exportIt = async () => {
    setSaving(true);
    onOutcome(null);
    try {
      const saved = await saveBackup(api, desktop);
      if (saved.kind === "saved") {
        onOutcome({
          tone: "done",
          text: saved.desktop
            ? `Saved the backup to ${saved.where}.`
            : `Downloaded ${saved.where}. Keep it somewhere safe: Import loads it back.`,
        });
      }
    } catch (failure) {
      onOutcome({
        tone: "failed",
        text: `The backup was not saved: ${failure instanceof Error ? failure.message : String(failure)}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const picked = (chosen: File | undefined) => {
    if (!chosen) return;
    onOutcome(null);
    if (mebibytes(chosen.size) > LIMIT_MIB) {
      onOutcome({
        tone: "failed",
        text: `${chosen.name} is too large for a backup: the limit is ${LIMIT_MIB} MB. Nothing was changed.`,
      });
      return;
    }
    setFile(chosen);
  };

  /** Runs what the question asked; the dialog stays only while waiting for a run could help. */
  const run = async <T,>(
    doing: "restore" | "reset",
    request: () => Promise<T>,
    said: (answer: T) => string,
  ) => {
    setBusy(true);
    setWaiting(null);
    try {
      const answer = await change(request);
      close();
      onOutcome({ tone: "done", text: said(answer) });
    } catch (failure) {
      if (isRunsActive(failure)) {
        setWaiting(refusalIn(failure, doing));
      } else {
        close();
        onOutcome({ tone: "failed", text: refusalIn(failure, doing) });
      }
    } finally {
      setBusy(false);
    }
  };

  const importIt = () => {
    if (!file) return;
    void run<Restored>(
      "restore",
      () => restoreFrom(api, file),
      (answer) => restoredWords(file.name, answer),
    );
  };

  const resetIt = () =>
    void run(
      "reset",
      async () =>
        unwrap(
          await api.client.POST("/api/reset", { body: { confirm: RESET } }),
        ) as Schemas["ResetAnswer"],
      resetWords,
    );

  return (
    <Section id="progress" title="Your progress">
      <Row
        id="settings-export"
        title="Export progress"
        note="Save everything to a file: solutions, drafts, stars, reviews and settings. Use it to move to another computer."
      >
        <button
          type="button"
          className="mc-button"
          aria-describedby="settings-export-note"
          disabled={saving}
          onClick={() => void exportIt()}
        >
          {saving ? "Saving…" : "Export…"}
        </button>
      </Row>
      <Row
        id="settings-import"
        title="Import progress"
        note="Load a file you exported. This replaces your current progress."
      >
        <input
          ref={picker}
          type="file"
          className="mc-sr-only"
          tabIndex={-1}
          aria-label="Backup file to import"
          accept=".db,.sqlite,.sqlite3,application/vnd.sqlite3,application/x-sqlite3"
          onChange={(event) => {
            picked(event.currentTarget.files?.[0]);
            // The same file picked again must count.
            event.currentTarget.value = "";
          }}
        />
        <button
          type="button"
          className="mc-button"
          aria-describedby="settings-import-note"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          Import…
        </button>
      </Row>
      <Row
        id="settings-reset"
        title="Reset all progress"
        note="Clears every solution, streak and review. A backup is taken first."
      >
        <button
          type="button"
          className="mc-button mc-settings-danger"
          aria-describedby="settings-reset-note"
          disabled={busy}
          onClick={() => {
            onOutcome(null);
            setResetting(true);
          }}
        >
          Reset progress
        </button>
      </Row>
      {dataDir !== null && (
        <p className="mc-settings-where">
          Your data is in <code>{dataDir}</code>
          {inContainer ? " inside the container" : " on this computer"}.
        </p>
      )}
      {outcome && (
        <p
          className={outcome.tone === "failed" ? "mc-settings-refusal" : "mc-settings-done"}
          role={outcome.tone === "failed" ? "alert" : "status"}
        >
          {outcome.text}
        </p>
      )}

      {file && (
        <Confirm title="Replace your progress with this file?" onCancel={busy ? () => {} : close}>
          <p>
            <strong>{file.name}</strong> ({sizeOf(file.size)}) will replace everything MoreCode has
            now: your solutions, drafts, stars, reviews and settings. Your progress as it is now is
            kept in the backups folder first, so you can bring it back with Import.
          </p>
          {waiting && (
            <p className="mc-settings-refusal" role="alert">
              {waiting}
            </p>
          )}
          <div className="mc-settings-confirm-actions">
            <button
              type="button"
              className="mc-button"
              onClick={close}
              disabled={busy}
              data-autofocus
            >
              Cancel
            </button>
            <button
              type="button"
              className="mc-button mc-button-primary"
              onClick={importIt}
              disabled={busy}
            >
              {busy ? "Importing…" : waiting ? "Try again" : "Replace my progress"}
            </button>
          </div>
        </Confirm>
      )}

      {resetting && (
        <Confirm title="Reset all progress?" onCancel={busy ? () => {} : close}>
          <p>
            This clears every solution, streak and review, and your drafts, stars and cases. Your
            settings stay. A backup of what is there is taken first, and Import brings it back.
          </p>
          <label htmlFor={typed} className="mc-settings-confirm-label">
            Type {RESET} to confirm
          </label>
          <input
            id={typed}
            className="mc-settings-confirm-input"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={word}
            data-autofocus
            onChange={(event) => setWord(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && word === RESET && !busy) {
                event.preventDefault();
                resetIt();
              }
            }}
          />
          {waiting && (
            <p className="mc-settings-refusal" role="alert">
              {waiting}
            </p>
          )}
          <div className="mc-settings-confirm-actions">
            <button type="button" className="mc-button" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className="mc-button mc-settings-danger"
              onClick={resetIt}
              disabled={busy || word !== RESET}
            >
              {busy ? "Resetting…" : waiting ? "Try again" : "Reset progress"}
            </button>
          </div>
        </Confirm>
      )}
    </Section>
  );
}
