import fc from "fast-check";
import { expect, test } from "vitest";
import type { Status } from "../components/StatusDot";
import { BEFORE, currentAt, learningPath, SHOWN, statusOf, windowStart } from "./learningPath";

const topic = (name: string, status: Status) => ({
  name,
  layer: 0,
  position: 0,
  total: 3,
  solved: status === "done" ? 3 : status === "progress" ? 1 : 0,
  attempted: 0,
  by_difficulty: {
    easy: { total: 0, solved: 0 },
    medium: { total: 0, solved: 0 },
    hard: { total: 0, solved: 0 },
  },
  done: status === "done",
  problems: [],
});

test("a topic is done, in progress once a problem is solved or tried, or not started", () => {
  expect(statusOf({ done: true, solved: 3, attempted: 0 })).toBe("done");
  expect(statusOf({ done: false, solved: 1, attempted: 0 })).toBe("progress");
  expect(statusOf({ done: false, solved: 0, attempted: 2 })).toBe("progress");
  expect(statusOf({ done: false, solved: 0, attempted: 0 })).toBe("todo");
});

test("shows the two done topics before the current one, the current one and those after it", () => {
  const statuses: Status[] = ["done", "done", "done", "done", "progress", "todo", "todo"];
  const all = [...statuses, ...Array.from({ length: 13 }, () => "todo" as const)];
  const path = learningPath(all.map((status, at) => topic(`T${at + 1}`, status)));
  expect(path.total).toBe(20);
  expect(path.topics.map((one) => one.name)).toEqual([
    "T3",
    "T4",
    "T5",
    "T6",
    "T7",
    "T8",
    "T9",
    "T10",
  ]);
  expect(path.topics.filter((one) => one.current).map((one) => one.name)).toEqual(["T5"]);
  expect(path.topics[0]).toMatchObject({ number: 3, status: "done" });
});

test("at the end of the path, and with every topic done, eight still show", () => {
  const done = Array.from({ length: 20 }, (_, at) => topic(`T${at + 1}`, "done"));
  const path = learningPath(done);
  expect(path.topics.map((one) => one.number)).toEqual([13, 14, 15, 16, 17, 18, 19, 20]);
  expect(path.topics.some((one) => one.current)).toBe(false);
});

test("the window holds the current topic, at most two before it, and as many as there are up to eight", () => {
  fc.assert(
    fc.property(
      fc.array(fc.constantFrom<Status>("done", "progress", "todo"), { maxLength: 40 }),
      (statuses) => {
        const path = learningPath(statuses.map((status, at) => topic(`T${at}`, status)));
        const current = currentAt(statuses);
        const start = windowStart(statuses.length, current);
        expect(path.topics).toHaveLength(Math.min(SHOWN, statuses.length));
        // In order, one after another.
        expect(path.topics.map((one) => one.number)).toEqual(
          path.topics.map((_, at) => start + at + 1),
        );
        if (current >= 0) {
          const shown = path.topics.findIndex((one) => one.current);
          expect(shown).toBeGreaterThanOrEqual(0);
          expect(path.topics.filter((one) => one.current)).toHaveLength(1);
          // Two before it, unless the path starts or ends too soon.
          if (current >= BEFORE && statuses.length - current >= SHOWN - BEFORE) {
            expect(shown).toBe(BEFORE);
          }
          // Everything before the current topic is done.
          for (const one of path.topics.slice(0, shown)) expect(one.status).toBe("done");
        } else {
          expect(path.topics.every((one) => !one.current)).toBe(true);
        }
      },
    ),
  );
});
