/*
 * What the update card, the rail's button and the bar's button share (docs/architecture/updates.md,
 * "The UI"): the shell's state, the requests they make of it one at a time, and how sizes and dates
 * are said.
 */
import { useEffect, useRef, useState } from "react";
import type { DesktopBridge, RestartResult, UpdateState } from "./desktop";

/** How long the answer to a refused restart, or a failed check, stays. */
export const NOTE_MS = 5000;
/** How long "MoreCode X is the latest" stays after a check from the card that found nothing. */
export const LATEST_MS = 3000;

/** The states with a release: the card, the rail's button and the bar's button show them. */
export type Shown = Extract<UpdateState, { version: string }>;

export const shown = (state: UpdateState | null): state is Shown =>
  state !== null && "version" in state;

/** The percentage as shown: a whole number from 0 to 100, never 100 before the download is. */
export function shownPercent(percent: number): number {
  return Number.isNaN(percent) ? 0 : Math.floor(Math.min(100, Math.max(0, percent)));
}

const MB = 1_000_000;

/** Bytes in MB: whole from 10 MB up, with one decimal below. */
function inMb(bytes: number, decimals: number): string {
  return (Math.max(0, bytes) / MB).toFixed(decimals);
}

const decimalsFor = (bytes: number) => (bytes >= 10 * MB ? 0 : 1);

/** `91 MB`. */
export function megabytes(bytes: number): string {
  return `${inMb(bytes, decimalsFor(bytes))} MB`;
}

/** `37 of 91 MB`, never more of it than there is; the percentage while the total is not known. */
export function progressOf(state: Extract<UpdateState, { kind: "downloading" }>): string {
  if (state.total <= 0) return `${shownPercent(state.percent)}%`;
  const decimals = decimalsFor(state.total);
  const done = Math.min(state.transferred, state.total);
  // Floored, so that it never says the whole before it is.
  const factor = 10 ** decimals;
  const so = (Math.floor((Math.max(0, done) / MB) * factor) / factor).toFixed(decimals);
  return `${so} of ${inMb(state.total, decimals)} MB`;
}

/** `19 December`, with the year when it is not this one; null for no date. */
export function releasedOn(iso: string | null, now = new Date()): string | null {
  if (iso === null) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

export function refusal(result: Extract<RestartResult, { ok: false }>): string {
  if (result.reason === "busy") return "A run is going: restart when it ends";
  if (result.reason === "cancelled") return "Update cancelled";
  return result.message;
}

/** The shell's state: what it says now, then each change. `null` until it has said anything. */
export function useUpdateState(bridge: DesktopBridge): UpdateState | null {
  const [state, setState] = useState<UpdateState | null>(null);
  useEffect(() => {
    let stopped = false;
    let changed = false;
    const stop = bridge.updates.onState((next) => {
      changed = true;
      setState(next);
    });
    bridge.updates
      .state()
      .then((first) => {
        // A change that arrived meanwhile is newer than this answer.
        if (!stopped && !changed) setState(first);
      })
      .catch(() => {});
    return () => {
      stopped = true;
      stop();
    };
  }, [bridge]);
  return state;
}

/** A line said for a while, then gone; a new one replaces it. */
function useNote(): [string | null, (note: string | null, ms?: number) => void] {
  const [note, setNote] = useState<{ text: string; ms: number } | null>(null);
  useEffect(() => {
    if (note === null) return;
    const timer = setTimeout(() => setNote(null), note.ms);
    return () => clearTimeout(timer);
  }, [note]);
  return [note?.text ?? null, (text, ms = NOTE_MS) => setNote(text === null ? null : { text, ms })];
}

/** What a check from the card came to, said on the idle line for a while. */
export type Checked =
  | { readonly kind: "latest" }
  | { readonly kind: "failed"; readonly message: string };

/**
 * The requests the update's buttons make, one at a time: a double click must not ask for two
 * restarts. `note` is why a restart was refused; `checked`, what Check came to.
 */
export function useUpdateActions(bridge: DesktopBridge) {
  const pending = useRef(false);
  const [note, setNote] = useNote();
  const [checked, setChecked] = useState<Checked | null>(null);

  useEffect(() => {
    if (checked === null) return;
    const ms = checked.kind === "latest" ? LATEST_MS : NOTE_MS;
    const timer = setTimeout(() => setChecked(null), ms);
    return () => clearTimeout(timer);
  }, [checked]);

  async function once(request: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setNote(null);
    try {
      await request();
    } finally {
      pending.current = false;
    }
  }

  return {
    note,
    checked,
    check: () =>
      once(async () => {
        setChecked(null);
        const result = await bridge.updates.check();
        if (!result.ok) setChecked({ kind: "failed", message: result.message });
        else if (result.state.kind === "idle") setChecked({ kind: "latest" });
      }).catch(() => setChecked({ kind: "failed", message: "the shell did not answer" })),
    download: () => once(() => bridge.updates.download()).catch(() => {}),
    restart: () =>
      once(async () => {
        const result = await bridge.updates.restart();
        if (!result.ok) setNote(refusal(result));
      }).catch(() => setNote("Could not restart to update")),
    // A refused retry leaves the error on screen, to be tried again.
    retry: () => once(() => bridge.updates.retry()).catch(() => {}),
  };
}

export type UpdateActions = ReturnType<typeof useUpdateActions>;
