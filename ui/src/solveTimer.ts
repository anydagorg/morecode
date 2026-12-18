/*
 * The solve timer's state machine, apart from React: a clock goes in, the next state comes out.
 * It counts up from when it was started, never by adding the ticks together, so a throttled or
 * missed interval, or a clock that does not run while the machine sleeps, cannot lose or invent
 * time. See docs/architecture/ui.md#the-timer.
 */
import { listeners } from "./screens/workspace/perProblem";

export type TimerMode = "stopwatch" | "countdown";
export type TimerPhase = "idle" | "running" | "paused" | "zero" | "accepted";
/**
 * Where the page is, for what leaving the problem does to the timer: a problem, the list of them,
 * or away, which is any other screen.
 */
export type TimerScreen = "problem" | "list" | "away";

/** The shortest and longest countdown the popup takes, in minutes. */
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 600;
/** What a new timer offers in countdown mode. */
export const DEFAULT_MINUTES = 25;
/** What "5 more minutes" adds. */
export const MORE_MINUTES = 5;
/** The API's limit: a week, in whole seconds. More is never sent. */
export const MAX_SOLVE_SECONDS = 604_800;

export interface TimerState {
  readonly mode: TimerMode;
  /** The countdown's length, in minutes, from 1 to 600. */
  readonly minutes: number;
  readonly phase: TimerPhase;
  /** The time counted up before `startedAt`, in milliseconds. */
  readonly elapsedMs: number;
  /** When the current running stretch began, from the injected clock. */
  readonly startedAt: number | null;
  /** The problem this timer belongs to; `null` when there is none. */
  readonly slug: string | null;
  readonly title: string | null;
  /** The problem whose timer is held while another screen is open, or `null`. */
  readonly pausedFrom: string | null;
  readonly screen: TimerScreen;
}

export function initial(): TimerState {
  return {
    mode: "stopwatch",
    minutes: DEFAULT_MINUTES,
    phase: "idle",
    elapsedMs: 0,
    startedAt: null,
    slug: null,
    title: null,
    pausedFrom: null,
    screen: "list",
  };
}

const targetMs = (state: TimerState) => state.minutes * 60_000;

/** The elapsed time, counting the running stretch up to `now`. */
export function elapsedAt(state: TimerState, now: number): number {
  if (state.phase !== "running" || state.startedAt === null) return state.elapsedMs;
  return state.elapsedMs + Math.max(now - state.startedAt, 0);
}

/** What the header shows, in whole seconds. A countdown shows what is left, the others what ran. */
export function shownSeconds(state: TimerState): number {
  const elapsed = state.elapsedMs;
  if (state.mode === "countdown" && state.phase !== "accepted") {
    return Math.max(0, Math.ceil((targetMs(state) - elapsed) / 1000));
  }
  return Math.floor(elapsed / 1000);
}

/** The elapsed time a Submit sends: counted up in both modes, capped at the countdown and a week. */
export function submitSeconds(state: TimerState, now: number): number {
  const counted =
    state.mode === "countdown"
      ? Math.min(elapsedAt(state, now), targetMs(state))
      : elapsedAt(state, now);
  return Math.min(Math.floor(counted / 1000), MAX_SOLVE_SECONDS);
}

/** `00:00`, and `h:mm:ss` from an hour, as the timer and the CLI show a time. */
export function formatTime(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const rest = `${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

/** Moves a running timer to `now`, and a countdown that reached zero to its zero. */
export function tick(state: TimerState, now: number): TimerState {
  if (state.phase !== "running" || state.startedAt === null) return state;
  if (now === state.startedAt) return state;
  const elapsed = elapsedAt(state, now);
  if (state.mode === "countdown" && elapsed >= targetMs(state)) {
    // At zero, whatever the clock says: the countdown stopped there, even if it was hidden.
    return { ...state, phase: "zero", elapsedMs: targetMs(state), startedAt: null };
  }
  return { ...state, elapsedMs: elapsed, startedAt: now };
}

export function start(state: TimerState, now: number): TimerState {
  if (state.phase === "running") return state;
  if (state.phase === "paused") {
    return { ...state, phase: "running", startedAt: now, pausedFrom: null };
  }
  // Idle, at zero and after an Accepted submission alike: a fresh run from the start.
  return { ...state, phase: "running", elapsedMs: 0, startedAt: now, pausedFrom: null };
}

/**
 * The first change to the code of the problem on screen starts a timer that has not been started:
 * one that runs, is paused (by hand, or held while another screen is open), stopped at zero or at an
 * Accepted submission is left as it is, so that pausing by hand is respected. After a Reset of the
 * timer, which empties it, the next change starts it again.
 */
export function typed(state: TimerState, slug: string, now: number): TimerState {
  if (state.phase !== "idle" || state.screen !== "problem" || state.slug !== slug) return state;
  return start(state, now);
}

export function pause(state: TimerState, now: number): TimerState {
  if (state.phase !== "running") return state;
  return { ...state, phase: "paused", elapsedMs: elapsedAt(state, now), startedAt: null };
}

export function reset(state: TimerState): TimerState {
  if (state.phase === "idle" && state.elapsedMs === 0 && state.startedAt === null) return state;
  return { ...state, phase: "idle", elapsedMs: 0, startedAt: null, pausedFrom: null };
}

/**
 * Nothing is being timed any more, and no problem is held for the reader's return: the data the
 * time belonged to was cleared or replaced. The screen stays what it is.
 */
export function forget(state: TimerState): TimerState {
  return { ...reset(state), slug: null, title: null, pausedFrom: null };
}

export function setMode(state: TimerState, mode: TimerMode): TimerState {
  if (state.mode === mode) return state;
  return reset({ ...state, mode });
}

export function setMinutes(state: TimerState, minutes: number): TimerState {
  const wanted = Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(minutes)));
  if (state.minutes === wanted) return state;
  return reset({ ...state, minutes: wanted });
}

/** The Accepted submission's time, frozen at what it was when Submit was pressed. */
export function accept(state: TimerState, slug: string, seconds: number): TimerState {
  if (state.slug !== slug || seconds <= 0 || state.phase === "idle") return state;
  if (state.phase === "accepted" && state.elapsedMs === seconds * 1000) return state;
  const capped = Math.min(seconds, MAX_SOLVE_SECONDS);
  return {
    ...state,
    phase: "accepted",
    elapsedMs: capped * 1000,
    startedAt: null,
    pausedFrom: null,
  };
}

/** "5 more minutes" at zero: a longer countdown, running again. */
export function extend(state: TimerState, now: number, by = MORE_MINUTES): TimerState {
  if (state.phase !== "zero" || state.mode !== "countdown") return state;
  const minutes = Math.min(MAX_MINUTES, state.minutes + by);
  // Already the longest countdown there is: there is no more time to add.
  if (minutes === state.minutes) return state;
  return { ...state, phase: "running", minutes, startedAt: now };
}

/** "Keep counting" at zero: upwards from the total elapsed time, as a stopwatch. */
export function keepCounting(state: TimerState, now: number): TimerState {
  if (state.phase !== "zero" || state.mode !== "countdown") return state;
  return { ...state, mode: "stopwatch", phase: "running", startedAt: now };
}

export type TimerScreenAddress =
  | { readonly kind: "problem"; readonly slug: string }
  | { readonly kind: "list" }
  | { readonly kind: "away" };

/**
 * What a move between screens does: the list and another problem reset the timer, and any other
 * screen holds it, paused or at zero, until the reader is back on the same problem. The wiki panel
 * inside a problem is not a screen, so it does not come here.
 */
export function visit(state: TimerState, next: TimerScreenAddress, now: number): TimerState {
  if (next.kind === "problem") {
    if (state.screen === "problem" && state.slug === next.slug) return state;
    if ((state.phase === "paused" || state.phase === "zero") && state.pausedFrom === next.slug) {
      return { ...state, screen: "problem", slug: next.slug, pausedFrom: null };
    }
    return { ...reset(state), screen: "problem", slug: next.slug, title: null, pausedFrom: null };
  }
  if (next.kind === "away") {
    // From one of these screens to another, what is held stays held.
    if (state.screen === "away") return state;
    // Up to now first: a countdown that has just ended is kept at its zero, as one paused is.
    const held = pause(tick(state, now), now);
    if (state.screen === "problem" && (held.phase === "paused" || held.phase === "zero")) {
      return { ...held, screen: "away", pausedFrom: state.slug };
    }
    return { ...reset(state), screen: "away", slug: null, title: null, pausedFrom: null };
  }
  if (state.screen === "list") return state;
  return { ...reset(state), screen: "list", slug: null, title: null, pausedFrom: null };
}

/** The loaded problem's title, for the paused bar of Learn and a lesson. */
export function setTitle(state: TimerState, slug: string, title: string): TimerState {
  if (state.slug !== slug && state.pausedFrom !== slug) return state;
  if (state.title === title) return state;
  return { ...state, title };
}

/** One timer, read by React with `useSyncExternalStore`. The clock is injected for the tests. */
export class SolveTimer {
  private state = initial();
  private readonly changes = listeners();

  constructor(private readonly now: () => number = () => performance.now()) {}

  readonly subscribe = (listener: () => void) => this.changes.subscribe(listener);
  readonly snapshot = () => this.state;

  start(): void {
    this.set(start(this.state, this.now()));
  }

  /** The code of the problem `slug` changed; see `typed`. */
  typed(slug: string): void {
    this.set(typed(this.state, slug, this.now()));
  }

  pause(): void {
    this.set(pause(this.state, this.now()));
  }

  reset(): void {
    this.set(reset(this.state));
  }

  tick(): void {
    this.set(tick(this.state, this.now()));
  }

  /** Drops the timer and the problem it was held for (`forget`). */
  forget(): void {
    this.set(forget(this.state));
  }

  setMode(mode: TimerMode): void {
    this.set(setMode(this.state, mode));
  }

  setMinutes(minutes: number): void {
    this.set(setMinutes(this.state, minutes));
  }

  extend(by = MORE_MINUTES): void {
    this.set(extend(this.state, this.now(), by));
  }

  keepCounting(): void {
    this.set(keepCounting(this.state, this.now()));
  }

  accept(slug: string, seconds: number): void {
    this.set(accept(this.state, slug, seconds));
  }

  visit(screen: TimerScreenAddress): void {
    this.set(visit(this.state, screen, this.now()));
  }

  setTitle(slug: string, title: string): void {
    this.set(setTitle(this.state, slug, title));
  }

  /** The time a Submit pressed now carries. */
  submitSeconds(): number {
    return submitSeconds(this.state, this.now());
  }

  private set(state: TimerState): void {
    if (state === this.state) return;
    this.state = state;
    this.changes.notify();
  }
}
