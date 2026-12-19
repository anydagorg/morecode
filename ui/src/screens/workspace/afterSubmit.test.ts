import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../api/client";
import { mockReview } from "../../api/mockReviews";
import { STEP_DAYS, thenLine } from "../../reviews";
import { streakWords, topicProgress } from "./afterSubmit";

type Topic = Schemas["PathItem"];

const topic = (name: string, solved: readonly boolean[], prefix = name): Topic =>
  ({
    name,
    slug: name.toLowerCase(),
    number: 1,
    group: null,
    builds_on: [],
    lesson: { minutes: 1, read: false, parts: [] },
    problems: solved.map((done, at) => ({
      slug: `${prefix}-${at}`,
      title: `${name} ${at}`,
      difficulty: "easy",
      status: done ? "solved" : "todo",
      solved: done,
      topics_hidden: false,
    })),
    solved: solved.filter(Boolean).length,
    total: solved.length,
    cards: 0,
    known: 0,
    due: 0,
    state: "in_progress",
  }) as Topic;

test("the next problem is the first unsolved one after this one, then from the start", () => {
  const path = [topic("Maps", [true, true, false, false, true])];
  expect(topicProgress(path, "Maps-0")?.next?.slug).toBe("Maps-2");
  expect(topicProgress(path, "Maps-2")?.next?.slug).toBe("Maps-3");
  // Only earlier ones are left: it goes round.
  expect(topicProgress([topic("Maps", [false, true, true])], "Maps-2")?.next?.slug).toBe("Maps-0");
  // Nothing is left.
  expect(topicProgress([topic("Maps", [true, true])], "Maps-1")?.next).toBeNull();
  expect(topicProgress(path, "other")).toBeNull();
});

test("whatever a topic holds, the next is another unsolved problem of that topic", () => {
  fc.assert(
    fc.property(
      fc.array(fc.boolean(), { minLength: 1, maxLength: 12 }),
      fc.nat(),
      (solved, pick) => {
        const at = pick % solved.length;
        const found = topicProgress([topic("T", solved), topic("U", [false])], `T-${at}`);
        expect(found?.name).toBe("T");
        expect(found?.total).toBe(solved.length);
        const next = found?.next;
        const others = solved.filter((_, i) => i !== at);
        if (!next) {
          expect(others.every(Boolean)).toBe(true);
        } else {
          const index = Number(next.slug.slice(2));
          expect(index).not.toBe(at);
          expect(solved[index]).toBe(false);
        }
      },
    ),
  );
});

test("the streak says what it was only when this Submit raised it", () => {
  const streak = (current: number) => ({ current, longest: current, today_done: true });
  expect(streakWords(streak(7), streak(6))).toBe("7 days, up from 6");
  expect(streakWords(streak(7), streak(7))).toBe("7 days");
  expect(streakWords(streak(1), streak(0))).toBe("1 day");
  expect(streakWords(streak(3), null)).toBe("3 days");
});

test("what follows a review is the steps after the one it comes back on", () => {
  const at = (step: number | null, by_hand = false) =>
    ({ ...mockReview(1, { step }), by_hand }) as Schemas["Review"];
  expect(thenLine(at(0))).toBe("Then on day 3, 7 and 30.");
  expect(thenLine(at(1))).toBe("Then on day 7 and 30.");
  expect(thenLine(at(2))).toBe("Then on day 30.");
  expect(thenLine(at(3))).toBe("Pass it and it is mastered.");
  // A date set by hand does not say what comes after it.
  expect(thenLine(at(0, true))).toBeNull();
  expect(thenLine(at(null))).toBeNull();
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 3 }), (step) => {
      const line = thenLine(at(step)) ?? "";
      for (const days of STEP_DAYS.slice(step + 1)) expect(line).toContain(String(days));
      for (const days of STEP_DAYS.slice(0, step + 1))
        expect(line).not.toMatch(new RegExp(`\\b${days}\\b`));
    }),
  );
});
