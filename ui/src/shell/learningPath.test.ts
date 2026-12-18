import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../api/client";
import { atLesson, BEFORE, learningPath, SHOWN, STATUS_OF, windowStart } from "./learningPath";

type State = Schemas["TopicState"];

const topic = (number: number, state: State, total = 3, lesson: string[] = []) => ({
  name: `T${number}`,
  slug: `t${number}`,
  number,
  state,
  total,
  lesson: { parts: lesson.map((slug) => ({ slug })) },
});

/** The server's current topic (`catalog/path.rs`): the first in progress, else the first not started. */
const currentOf = (topics: readonly ReturnType<typeof topic>[]) =>
  (topics.find((one) => one.state === "in_progress") ?? topics.find((one) => one.state !== "done"))
    ?.slug ?? null;

test("each state of the server has its dot", () => {
  expect(STATUS_OF).toEqual({ done: "done", in_progress: "progress", not_started: "todo" });
});

test("shows the two topics before the current one, the current one and those after it", () => {
  const states: State[] = ["done", "done", "done", "done", "in_progress", "not_started"];
  const all = [...states, ...Array.from({ length: 14 }, () => "not_started" as const)];
  const topics = all.map((state, at) => topic(at + 1, state));
  const path = learningPath(topics, "t5");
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
  const done = Array.from({ length: 20 }, (_, at) => topic(at + 1, "done"));
  const path = learningPath(done, null);
  expect(path.topics.map((one) => one.number)).toEqual([13, 14, 15, 16, 17, 18, 19, 20]);
  expect(path.topics.some((one) => one.current)).toBe(false);
});

test("a topic leads to its lesson, with a problem or without", () => {
  const path = learningPath(
    [
      topic(1, "not_started", 0, ["big-o", "big-o-traps"]),
      topic(2, "not_started"),
      { ...topic(3, "done", 0), slug: "heap-priority-queue" },
    ],
    "t1",
  );
  expect(path.topics.map((one) => one.to)).toEqual([
    "/learn/t1",
    "/learn/t2",
    "/learn/heap-priority-queue",
  ]);
});

test("the window holds the current topic, at most two before it, and as many as there are up to eight", () => {
  fc.assert(
    fc.property(
      fc.array(fc.constantFrom<State>("done", "in_progress", "not_started"), { maxLength: 40 }),
      (states) => {
        const topics = states.map((state, at) => topic(at + 1, state));
        const current = currentOf(topics);
        const path = learningPath(topics, current);
        const at = topics.findIndex((one) => one.slug === current);
        const start = windowStart(states.length, at);
        expect(path.topics).toHaveLength(Math.min(SHOWN, states.length));
        // In order, one after another, numbered as the server numbers them.
        expect(path.topics.map((one) => one.number)).toEqual(
          path.topics.map((_, offset) => start + offset + 1),
        );
        if (at >= 0) {
          const shown = path.topics.findIndex((one) => one.current);
          expect(shown).toBeGreaterThanOrEqual(0);
          expect(path.topics.filter((one) => one.current)).toHaveLength(1);
          // Two before it, unless the path starts or ends too soon.
          if (at >= BEFORE && states.length - at >= SHOWN - BEFORE) expect(shown).toBe(BEFORE);
        } else {
          expect(path.topics.every((one) => !one.current)).toBe(true);
        }
      },
    ),
  );
});

test("at most one topic has its lesson open, at any of its parts, and none at another screen", () => {
  const slug = fc.stringMatching(/^[a-z][a-z0-9-]{0,12}$/);
  fc.assert(
    fc.property(
      fc.uniqueArray(slug, { minLength: 1, maxLength: 12 }),
      fc.nat(),
      fc.option(slug, { nil: undefined }),
      (slugs, pick, part) => {
        const opened = slugs[pick % slugs.length] ?? "";
        const pathname = part ? `/learn/${opened}/${part}` : `/learn/${opened}`;
        const lit = slugs.filter((one) => atLesson(pathname, `/learn/${one}`));
        expect(lit).toEqual([opened]);
        for (const place of ["/today", "/review", "/problems", "/learn", "/settings"]) {
          expect(slugs.filter((one) => atLesson(place, `/learn/${one}`))).toEqual([]);
        }
      },
    ),
  );
});
