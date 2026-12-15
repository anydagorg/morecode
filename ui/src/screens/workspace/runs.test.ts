// @vitest-environment node
import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../api/client";
import { apply, busy, type RunEvent, type RunState, started } from "./runs";

const report = (index: number): RunEvent => ({
  event: "case",
  index,
  name: `pack:${index + 1}`,
  verdict: "accepted",
  time_ns: 1,
  input: [index],
  expected: index,
  output: index,
  output_truncated: false,
  message: null,
  stdout: "",
  stderr: "",
});

const finished = (total: number): RunEvent => ({
  event: "finished",
  verdict: "accepted",
  passed: total,
  total,
  runtime_ns: 1,
  memory_bytes: 1,
  cpu_time_ns: 1,
  wall_time_ns: 1,
  ref_ratio: null,
  comparison: null,
  failed_case: null,
  error: null,
  syntax_error: null,
  stdout: "",
  stderr: "",
  submission: 1,
  record_error: null,
});

const step = (compared: boolean, step: Schemas["RunStep"]): RunEvent[] =>
  compared ? [{ event: "step", step }] : [];

/** A stream as the server sends it: queued places, the start, the cases in order, one end. */
const stream = fc
  .record({
    queued: fc.array(fc.nat(5), { maxLength: 4 }),
    total: fc.nat(6),
    compared: fc.boolean(),
  })
  .map(({ queued, total, compared }): RunEvent[] => [
    ...queued.map((position): RunEvent => ({ event: "queued", position })),
    { event: "started", total },
    ...step(compared, "reference"),
    ...step(compared, "solution"),
    ...Array.from({ length: total }, (_, i) => report(i)),
    ...step(compared, "comparing"),
    finished(total),
  ]);

const read = (run: RunState, events: readonly RunEvent[]) => events.reduce(apply, run);
const RANK = { starting: 0, queued: 1, running: 2, finished: 3, lost: -1, refused: -1 };

test("a run only moves forwards, and ends finished with each case once, in order", () => {
  fc.assert(
    fc.property(stream, (events) => {
      let run = started("run", 1);
      for (const event of events) {
        const next = apply(run, event);
        expect(RANK[next.phase]).toBeGreaterThanOrEqual(RANK[run.phase]);
        run = next;
      }
      expect(run.phase).toBe("finished");
      expect(busy(run)).toBe(false);
      expect(run.cases.map(({ index }) => index)).toEqual(
        Array.from({ length: run.total ?? 0 }, (_, i) => i),
      );
    }),
  );
});

test("a stream read again from the start after it broke says the same", () => {
  fc.assert(
    fc.property(stream, fc.nat(), (events, cut) => {
      const whole = read(started("submit", 1), events);
      const part = read(started("submit", 1), events.slice(0, cut % (events.length + 1)));
      const again = read(part, events);
      // The queue position is of a moment, and means nothing once the run has begun.
      const { position: _, ...rest } = again;
      const { position: __, ...expected } = whole;
      expect(rest).toEqual(expected);
    }),
  );
});

test("nothing follows finished", () => {
  fc.assert(
    fc.property(stream, stream, (events, more) => {
      const run = read(started("run", 1), events);
      expect(read(run, more)).toBe(run);
    }),
  );
});
