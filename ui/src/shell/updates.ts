/*
 * What the update button and Settings share (docs/architecture/updates.md, "The UI"): the shell's
 * state, the requests they make of it one at a time, and how it, sizes and dates are said.
 */
import { useEffect, useRef, useState } from "react";
import type { DesktopBridge, RestartResult, UpdateRelease, UpdateState } from "./desktop";

/** How long the answer to a refused restart, or a failure that has just come, stays. */
export const NOTE_MS = 5000;

/** The states with a release. */
export type Shown = Extract<UpdateState, { version: string }>;

/** What the button shows: a state with a release, or the check that follows a failed download. */
export type Seen = Shown | ({ readonly kind: "checking" } & UpdateRelease);

/** What is seen after `before` when the shell says `next`; null shows nothing. */
export function seenAfter(before: Seen | null, next: UpdateState): Seen | null {
  if ("version" in next) return next;
  // A Retry checks first: the button stays, so that it keeps the pointer and the focus.
  if (next.kind === "checking" && (before?.kind === "error" || before?.kind === "checking")) {
    const { version, notes, publishedAt, size, page } = before;
    return { kind: "checking", version, notes, publishedAt, size, page };
  }
  return null;
}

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

/** What the button is called: the state, and what a press does. */
export function buttonName(state: Seen): string {
  const name = `MoreCode ${state.version}`;
  switch (state.kind) {
    case "available":
      return `Download ${name}`;
    case "downloading":
      return `Downloading ${name}: ${shownPercent(state.percent)}%`;
    case "ready":
      return `Restart to update to ${name}`;
    case "installing":
      return `Installing ${name}…`;
    case "checking":
      return `Looking for ${name} again…`;
    case "error":
      return `${name} did not ${state.stage}: ${state.message}. Retry`;
  }
}

/** The popover's title: the state, and what a click does. The version is on the line under it. */
export function noteTitle(state: Seen): string {
  switch (state.kind) {
    case "available":
      return "Update available. Click to download.";
    case "downloading":
      return "Downloading the update";
    case "ready":
      return "Update downloaded. Click to restart.";
    case "installing":
      return "Installing the update…";
    case "checking":
      return "Looking for the update again…";
    case "error":
      return `The update did not ${state.stage}. Click to retry.`;
  }
}

export function refusal(result: Extract<RestartResult, { ok: false }>): string {
  if (result.reason === "busy") return "A run is going: restart when it ends";
  if (result.reason === "cancelled") return "Update cancelled";
  return result.message;
}

/** What the button shows: what the shell says now, then each change. */
export function useSeen(bridge: DesktopBridge): Seen | null {
  const [seen, setSeen] = useState<Seen | null>(null);
  useEffect(() => {
    let stopped = false;
    let changed = false;
    const say = (next: UpdateState) => setSeen((before) => seenAfter(before, next));
    const stop = bridge.updates.onState((next) => {
      changed = true;
      say(next);
    });
    bridge.updates
      .state()
      .then((first) => {
        // A change that arrived meanwhile is newer than this answer.
        if (!stopped && !changed) say(first);
      })
      .catch(() => {});
    return () => {
      stopped = true;
      stop();
    };
  }, [bridge]);
  return seen;
}

/**
 * The requests the update's buttons make, one at a time: a double click must not ask for two
 * restarts. `note` is why a restart was refused, for a while.
 */
export function useUpdateActions(bridge: DesktopBridge) {
  const pending = useRef(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (note === null) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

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

/** What a press does in a state; undefined while there is nothing to press. */
export function actionOf(state: Seen, actions: UpdateActions): (() => Promise<void>) | undefined {
  if (state.kind === "available") return actions.download;
  if (state.kind === "ready") return actions.restart;
  if (state.kind === "error") return actions.retry;
  return undefined;
}
