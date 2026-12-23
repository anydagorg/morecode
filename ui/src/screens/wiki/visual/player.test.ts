import fc from "fast-check";
import { expect, test } from "vitest";
import {
  advance,
  advancePlain,
  PLAIN_START,
  type PlainAction,
  type PlainState,
  type PlayerAction,
  type PlayerState,
  START,
} from "./player";

const steps = fc.integer({ min: 2, max: 60 });
const action = (count: number): fc.Arbitrary<PlayerAction> =>
  fc.oneof(
    fc.constantFrom<PlayerAction>(
      { type: "play" },
      { type: "back" },
      { type: "next" },
      { type: "tick" },
    ),
    fc.integer({ min: -3, max: count + 3 }).map((to): PlayerAction => ({ type: "go", to })),
  );
/** A player after any use of it. */
const used = steps.chain((count) =>
  fc.record({
    count: fc.constant(count),
    state: fc
      .array(action(count), { maxLength: 80 })
      .map((actions) =>
        actions.reduce((state: PlayerState, one) => advance(state, one, count), START),
      ),
  }),
);

test("Back undoes Next, and Next undoes Back, from any step", () => {
  fc.assert(
    fc.property(used, ({ count, state }) => {
      const go = (from: PlayerState, type: "back" | "next") => advance(from, { type }, count);
      if (state.at < count - 1) expect(go(go(state, "next"), "back").at).toBe(state.at);
      if (state.at > 0) expect(go(go(state, "back"), "next").at).toBe(state.at);
    }),
  );
});

test("it is always on a step, and never plays at the end or after it was moved", () => {
  fc.assert(
    fc.property(used, ({ count, state }) => {
      expect(state.at).toBeGreaterThanOrEqual(0);
      expect(state.at).toBeLessThan(count);
      if (state.at === count - 1) expect(state.playing).toBe(false);
      for (const type of ["back", "next"] as const) {
        expect(advance(state, { type }, count).playing).toBe(false);
      }
    }),
  );
});

test("playing goes through every step once, and Again from the first", () => {
  fc.assert(
    fc.property(steps, (count) => {
      let state = advance(START, { type: "play" }, count);
      const shown = [START.at, state.at];
      while (state.playing) {
        state = advance(state, { type: "tick" }, count);
        shown.push(state.at);
      }
      expect(shown).toEqual(Array.from({ length: count }, (_, i) => i));
      expect(advance(state, { type: "play" }, count)).toEqual({ at: 0, playing: true });
      expect(advance(state, { type: "tick" }, count)).toBe(state);
    }),
  );
});

const usedPlain = steps.chain((count) =>
  fc.record({
    count: fc.constant(count),
    state: fc
      .array(fc.oneof(action(count), fc.constant<PlainAction>({ type: "arrive" })), {
        maxLength: 80,
      })
      .map((actions) =>
        actions.reduce((state: PlainState, one) => advancePlain(state, one, count), PLAIN_START),
      ),
  }),
);

test("without code, playing begins with what moves in the first step, and goes through all", () => {
  fc.assert(
    fc.property(steps, (count) => {
      let state = advancePlain(PLAIN_START, { type: "play" }, count);
      const shown = [state.at];
      while (state.playing) {
        expect(state.arrived).toBe(false);
        state = advancePlain(state, { type: "arrive" }, count);
        state = advancePlain(state, { type: "tick" }, count);
        shown.push(state.at);
      }
      expect(shown).toEqual(Array.from({ length: count }, (_, i) => i));
      expect(state.turn).toBe(count);
    }),
  );
});

test("a step begins again only when another one is shown, and stopping it settles it", () => {
  fc.assert(
    fc.property(usedPlain, ({ count, state }) => {
      for (const type of ["back", "next"] as const) {
        const next = advancePlain(state, { type }, count);
        expect(next.playing).toBe(false);
        expect(next.turn).toBe(next.at === state.at ? state.turn : state.turn + 1);
        expect(next.arrived).toBe(next.at === state.at);
      }
      if (state.playing) {
        const paused = advancePlain(state, { type: "play" }, count);
        expect(paused).toEqual({ ...state, playing: false, arrived: true });
      }
    }),
  );
});
