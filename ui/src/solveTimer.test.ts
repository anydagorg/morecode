import fc from "fast-check";
import { expect, test } from "vitest";
import {
  accept,
  elapsedAt,
  extend,
  formatTime,
  initial,
  keepCounting,
  MAX_MINUTES,
  MAX_SOLVE_SECONDS,
  pause,
  reset,
  SolveTimer,
  setMinutes,
  setMode,
  setTitle,
  shownSeconds,
  start,
  submitSeconds,
  type TimerScreenAddress,
  type TimerState,
  tick,
  typed,
  visit,
} from "./solveTimer";

const A = { kind: "problem", slug: "a" } as const;
const B = { kind: "problem", slug: "b" } as const;
const AWAY = { kind: "away" } as const;
const LIST = { kind: "list" } as const;

/** A timer on problem `a`, with the title the Wiki bar shows. */
function opened(now = 0): TimerState {
  return setTitle(visit(initial(), A, now), "a", "Problem A");
}

const countdown = (minutes: number, now = 0) =>
  setMinutes(setMode(opened(now), "countdown"), minutes);

test("opening a problem starts nothing, and waiting keeps 00:00", () => {
  const state = opened(1_000);
  expect(state.phase).toBe("idle");
  expect(shownSeconds(state)).toBe(0);
  expect(shownSeconds(tick(state, 1_000 + 60_000))).toBe(0);
  expect(formatTime(0)).toBe("00:00");
  expect(formatTime(3_723)).toBe("1:02:03");
});

test("a stopwatch counts, pauses, resumes and resets", () => {
  let state = start(opened(1_000), 1_000);
  expect(shownSeconds(tick(state, 4_000))).toBe(3);

  state = tick(state, 4_000);
  state = pause(state, 5_500);
  expect(state.phase).toBe("paused");
  expect(shownSeconds(state)).toBe(4);
  expect(elapsedAt(state, 99_000)).toBe(4_500);

  state = start(state, 10_000);
  state = tick(state, 12_000);
  expect(shownSeconds(state)).toBe(6);

  state = reset(state);
  expect(state.phase).toBe("idle");
  expect(shownSeconds(state)).toBe(0);
});

test("a countdown counts down, stops at zero, and offers more minutes or a stopwatch", () => {
  let state = countdown(1, 0);
  expect(shownSeconds(state)).toBe(60);

  state = tick(start(state, 0), 30_000);
  expect(shownSeconds(state)).toBe(30);

  // Ended while hidden: the next tick is 30 s late, but zero is where it stopped.
  state = tick(state, 90_000);
  expect(state.phase).toBe("zero");
  expect(shownSeconds(state)).toBe(0);
  expect(state.elapsedMs).toBe(60_000);
  expect(submitSeconds(state, 90_000)).toBe(60);

  const more = extend(state, 90_000);
  expect(more.phase).toBe("running");
  expect(more.minutes).toBe(6);
  expect(shownSeconds(more)).toBe(300);

  const atZero = tick(more, 90_000 + 300_000);
  expect(atZero.phase).toBe("zero");
  const counting = keepCounting(atZero, 400_000);
  expect(counting.mode).toBe("stopwatch");
  expect(counting.phase).toBe("running");
  expect(shownSeconds(tick(counting, 401_000))).toBe(361);

  // At the longest countdown there is, there is nothing to add.
  const longest = setMinutes(setMode(opened(0), "countdown"), MAX_MINUTES);
  const stopped = tick(start(longest, 0), MAX_MINUTES * 60_000);
  expect(stopped.phase).toBe("zero");
  expect(extend(stopped, MAX_MINUTES * 60_000)).toBe(stopped);
});

test("changing the mode or the minutes resets the timer, within 1 and 600", () => {
  let state = tick(start(opened(0), 0), 10_000);
  expect(shownSeconds(state)).toBe(10);
  state = setMode(state, "countdown");
  expect(state.phase).toBe("idle");
  expect(shownSeconds(state)).toBe(25 * 60);
  state = setMinutes(state, 0);
  expect(state.minutes).toBe(1);
  state = setMinutes(state, 601);
  expect(state.minutes).toBe(MAX_MINUTES);
  state = tick(start(state, 0), 5_000);
  state = setMinutes(state, 45);
  expect(state.phase).toBe("idle");
  expect(shownSeconds(state)).toBe(45 * 60);
});

test("an Accepted submission freezes the time it was sent, and nothing else does", () => {
  let state = tick(start(opened(0), 0), 842_000);
  expect(submitSeconds(state, 842_000)).toBe(842);
  state = accept(state, "a", 842);
  expect(state.phase).toBe("accepted");
  expect(shownSeconds(state)).toBe(842);
  expect(shownSeconds(tick(state, 999_999))).toBe(842);
  expect(accept(state, "b", 1)).toBe(state);
  const idle = initial();
  expect(accept(idle, "a", 1)).toBe(idle);
  const resetState = opened(0);
  expect(accept(resetState, "a", 1)).toBe(resetState);
  // A fresh start begins at zero.
  expect(shownSeconds(start(state, 999_999))).toBe(0);
});

test("the time sent is never over the countdown or a week", () => {
  let state = countdown(1, 0);
  state = start(state, 0);
  // A tick that is hours late: the countdown stopped at its own end.
  expect(submitSeconds(state, 3_600_000)).toBe(60);

  state = start(setMode(state, "stopwatch"), 0);
  expect(submitSeconds(state, (MAX_SOLVE_SECONDS + 1_000) * 1_000)).toBe(MAX_SOLVE_SECONDS);
});

test("the list and another problem reset, and any other screen pauses and comes back", () => {
  let state = tick(start(opened(0), 0), 10_000);
  expect(visit(state, LIST, 10_000).phase).toBe("idle");
  expect(visit(state, LIST, 10_000).slug).toBeNull();
  expect(shownSeconds(visit(state, LIST, 10_000))).toBe(0);

  // Another problem, from the problem list or straight from this one.
  state = visit(state, B, 10_000);
  expect(state.slug).toBe("b");
  expect(state.phase).toBe("idle");
  expect(shownSeconds(state)).toBe(0);

  // Another screen, such as Learn or Review, pauses this problem at its time.
  state = tick(start(opened(0), 0), 754_000);
  state = visit(state, AWAY, 754_000);
  expect(state.phase).toBe("paused");
  expect(state.pausedFrom).toBe("a");
  expect(state.title).toBe("Problem A");
  expect(shownSeconds(state)).toBe(754);
  // Moving on among those screens keeps it.
  state = visit(state, AWAY, 1_000_000);
  expect(state.pausedFrom).toBe("a");
  expect(shownSeconds(state)).toBe(754);

  // Back to the same problem: still paused, not resumed by itself.
  state = visit(state, A, 2_000_000);
  expect(state.screen).toBe("problem");
  expect(state.phase).toBe("paused");
  expect(state.pausedFrom).toBeNull();
  expect(shownSeconds(state)).toBe(754);
  state = start(state, 2_000_000);
  state = tick(state, 2_002_000);
  expect(shownSeconds(state)).toBe(756);

  // From there to the list, or to another problem, resets it.
  expect(visit(visit(state, AWAY, 3_000_000), LIST, 3_000_000).phase).toBe("idle");
  state = visit(visit(state, AWAY, 3_000_000), B, 3_000_000);
  expect(state.slug).toBe("b");
  expect(state.phase).toBe("idle");
  expect(shownSeconds(state)).toBe(0);
});

test("a countdown at zero is still at zero after another screen", () => {
  // It ends a moment before another screen opens, and no tick saw it.
  let state = visit(start(countdown(15), 0), AWAY, 15 * 60_000 + 100);
  expect(state.phase).toBe("zero");
  expect(state.pausedFrom).toBe("a");
  state = visit(state, A, 2_000_000);
  expect(state.phase).toBe("zero");
  expect(state.pausedFrom).toBeNull();
  expect(submitSeconds(state, 2_000_000)).toBe(900);
  expect(visit(visit(state, AWAY, 0), B, 0).phase).toBe("idle");
});

test("whatever the moves, a held time is the same until the problem is back", () => {
  const moves = fc.constantFrom<TimerScreenAddress>(A, B, AWAY, LIST);
  fc.assert(
    fc.property(fc.array(moves), (path) => {
      let state = tick(start(opened(0), 0), 90_000);
      // The only way to still hold A's time: away from it, and nowhere else since, then back.
      let held = true;
      let now = 90_000;
      for (const next of path) {
        now += 1_000;
        held &&= next === AWAY || next === A;
        state = tick(visit(state, next, now), now);
        if (!held) break;
        const away = state.screen === "away";
        expect(state.pausedFrom).toBe(away ? "a" : null);
        if (away) expect(state.phase).toBe("paused");
      }
      if (!held) return;
      const back = visit(state, A, now + 1_000);
      // Running if it never left; otherwise paused at the time it was left with.
      expect(back.slug).toBe("a");
      expect(shownSeconds(back)).toBeGreaterThanOrEqual(90);
      expect(["running", "paused"]).toContain(back.phase);
    }),
  );
});

test("the store moves on with an injected clock", () => {
  let now = 0;
  const timer = new SolveTimer(() => now);
  timer.visit(A);
  timer.setTitle("a", "Problem A");
  expect(timer.snapshot().phase).toBe("idle");
  timer.start();
  now = 3_000;
  timer.tick();
  expect(shownSeconds(timer.snapshot())).toBe(3);
  timer.pause();
  now = 60_000;
  timer.tick();
  expect(shownSeconds(timer.snapshot())).toBe(3);
  expect(timer.submitSeconds()).toBe(3);
  timer.accept("a", 3);
  expect(timer.snapshot().phase).toBe("accepted");
});

test("typing starts a timer that has not been started, on its own problem only", () => {
  const state = typed(opened(1_000), "a", 1_000);
  expect(state.phase).toBe("running");
  expect(shownSeconds(tick(state, 4_000))).toBe(3);
  // A countdown starts from its full length, as when started by hand.
  const counting = typed(countdown(2, 0), "a", 0);
  expect(counting.phase).toBe("running");
  expect(shownSeconds(tick(counting, 10_000))).toBe(110);

  const idle = opened(0);
  // Not the problem on screen, and not a problem at all.
  expect(typed(idle, "b", 0)).toBe(idle);
  const nothing = initial();
  expect(typed(nothing, "a", 0)).toBe(nothing);
  expect(typed(visit(idle, AWAY, 0), "a", 0).phase).toBe("idle");
  expect(typed(visit(idle, LIST, 0), "a", 0).phase).toBe("idle");
});

test("typing leaves a timer that runs, is paused, ended or accepted as it is", () => {
  const running = tick(start(opened(0), 0), 5_000);
  expect(typed(running, "a", 9_000)).toBe(running);

  const paused = pause(running, 5_000);
  expect(typed(paused, "a", 9_000)).toBe(paused);
  // Held while another screen is open, and back again: still paused.
  const back = visit(visit(running, AWAY, 5_000), A, 6_000);
  expect(back.phase).toBe("paused");
  expect(typed(back, "a", 9_000)).toBe(back);

  const zero = tick(start(countdown(1), 0), 90_000);
  expect(zero.phase).toBe("zero");
  expect(typed(zero, "a", 99_000)).toBe(zero);

  const accepted = accept(running, "a", 5);
  expect(accepted.phase).toBe("accepted");
  expect(typed(accepted, "a", 99_000)).toBe(accepted);

  // A reset by hand empties it: the next change starts it.
  expect(typed(reset(paused), "a", 9_000).phase).toBe("running");
});

test("whatever came before, typing never changes a timer that is not idle", () => {
  const moves = fc.constantFrom(
    "start",
    "pause",
    "tick",
    "reset",
    "typed",
    "away",
    "back",
    "accept",
  );
  fc.assert(
    fc.property(fc.array(moves, { maxLength: 30 }), (path) => {
      let state = opened(0);
      let now = 0;
      for (const move of path) {
        now += 1_500;
        if (move === "typed") {
          const next = typed(state, "a", now);
          if (state.phase !== "idle" || state.screen !== "problem") expect(next).toBe(state);
          else expect(next.phase).toBe("running");
          state = next;
        } else if (move === "start") state = start(state, now);
        else if (move === "pause") state = pause(state, now);
        else if (move === "tick") state = tick(state, now);
        else if (move === "reset") state = reset(state);
        else if (move === "away") state = visit(state, AWAY, now);
        else if (move === "back") state = visit(state, A, now);
        else state = accept(state, "a", 7);
      }
      // However it got here, only a running timer counts; typing was never what stopped one.
      expect(["idle", "running", "paused", "zero", "accepted"]).toContain(state.phase);
    }),
  );
});

test("the store starts on typing with an injected clock", () => {
  let now = 0;
  const timer = new SolveTimer(() => now);
  timer.visit(A);
  timer.typed("a");
  now = 3_000;
  timer.tick();
  expect(shownSeconds(timer.snapshot())).toBe(3);
  timer.pause();
  timer.typed("a");
  expect(timer.snapshot().phase).toBe("paused");
});
