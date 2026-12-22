import fc from "fast-check";
import { expect, test } from "vitest";
import {
  groupsOf,
  lessonOf,
  neighbours,
  nextTopic,
  nextUnsolved,
  pageOf,
  partName,
  partOf,
  partPath,
  percent,
  shownProblems,
} from "./path";

const slug = fc.stringMatching(/^[a-z0-9]+(-[a-z0-9]+)*$/);

const part = (slug: string, title: string, overview: boolean) => ({
  slug,
  title,
  overview,
  minutes: 1,
  read: false,
  read_at: null,
});
const lesson = (parts: ReturnType<typeof part>[]) => ({
  parts,
  minutes: parts.length,
  read: false,
});

/** Topics with distinct slugs, whose parts are distinct pages across the whole path. */
const path = fc.uniqueArray(slug, { minLength: 0, maxLength: 30 }).chain((pages) =>
  fc.array(fc.nat(4), { minLength: 1, maxLength: 8 }).map((sizes) => {
    let at = 0;
    return sizes.map((size, n) => {
      const parts = pages.slice(at, at + size).map((page, i) => part(page, page, i === 0));
      at += size;
      return { slug: `topic-${n}`, lesson: lesson(parts) };
    });
  }),
);

test("every part of every lesson has an address, which names that part again", () => {
  fc.assert(
    fc.property(path, (topics) => {
      for (const topic of topics) {
        topic.lesson.parts.forEach((part, at) => {
          const found = lessonOf(topics, part.slug);
          expect(found?.topic).toBe(topic.slug);
          expect(found?.address).toBe(partPath(topic, part.slug));
          // The first part is the lesson's own address; the others have one each.
          const [, , named] = found?.address.split("/").slice(1) ?? [];
          expect(named === undefined).toBe(at === 0);
          expect(partOf(topic, named)).toBe(part);
        });
      }
    }),
  );
});

test("a page that no lesson shows has no address, and a part another lesson has is not this one's", () => {
  const [a, b] = [
    { slug: "a", lesson: lesson([part("one", "One", true)]) },
    { slug: "b", lesson: lesson([]) },
  ];
  expect(lessonOf([a, b], "two")).toBeNull();
  expect(partOf(a, "two")).toBeUndefined();
  expect(partOf(b, undefined)).toBeUndefined();
  expect(partPath({ slug: "heap-priority-queue", lesson: lesson([]) }, "x")).toBe(
    "/learn/heap-priority-queue/x",
  );
});

test("the overview is called Overview, a pattern page by its title", () => {
  expect(partName({ overview: true, title: "Two pointers" })).toBe("Overview");
  expect(partName({ overview: false, title: "Fixed window" })).toBe("Fixed window");
});

test("the groups are runs of the path, in its order, and put together they are the path", () => {
  const group = fc.option(fc.constantFrom("Foundations", "Core patterns", "Extras"), {
    nil: null,
  });
  fc.assert(
    fc.property(fc.array(fc.record({ group, n: fc.nat() })), (topics) => {
      const runs = groupsOf(topics);
      expect(runs.flatMap((run) => run.topics)).toEqual(topics);
      for (const [at, run] of runs.entries()) {
        expect(run.topics.length).toBeGreaterThan(0);
        expect(run.topics.every((topic) => topic.group === run.group)).toBe(true);
        if (at > 0) expect(runs[at - 1]?.group).not.toBe(run.group);
      }
    }),
  );
});

test("a share is a whole percentage from 0 to 100, and 0 of nothing", () => {
  fc.assert(
    fc.property(fc.nat(500), fc.nat(500), (part, whole) => {
      const value = percent(part, whole);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
      if (whole === 0) expect(value).toBe(0);
      if (whole > 0 && part >= whole) expect(value).toBe(100);
    }),
  );
});

test("the problem to solve next is the first unsolved one the lesson may name", () => {
  const problem = fc.record({
    slug,
    title: slug,
    difficulty: fc.constantFrom("easy" as const, "medium" as const, "hard" as const),
    status: fc.constantFrom("todo" as const, "attempted" as const, "solved" as const),
    solved: fc.boolean(),
    topics_hidden: fc.boolean(),
  });
  fc.assert(
    fc.property(fc.array(problem), (problems) => {
      const topic = { problems };
      const shown = shownProblems(topic);
      expect(shown.every((one) => !one.topics_hidden)).toBe(true);
      expect(nextUnsolved(topic)).toBe(shown.find((one) => !one.solved));
    }),
  );
});

test("the topic after one is the one after it on the path, and the last has none", () => {
  const topics = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
  expect(nextTopic(topics, "a")?.slug).toBe("b");
  expect(nextTopic(topics, "b")?.slug).toBe("c");
  expect(nextTopic(topics, "c")).toBeUndefined();
  expect(nextTopic(topics, "nowhere")).toBeUndefined();
});

test("a part's neighbours are the parts either side of it, so Next walks the lesson from first to last", () => {
  fc.assert(
    fc.property(path, (topics) => {
      for (const topic of topics) {
        const { parts } = topic.lesson;
        parts.forEach((one, at) => {
          const around = neighbours(topic, one);
          expect(around.previous).toBe(parts[at - 1]);
          expect(around.next).toBe(parts[at + 1]);
        });
        // From the first part, following Next reaches every part once, in order, and ends.
        const walked: string[] = [];
        for (
          let here: { slug: string } | undefined = parts[0];
          here;
          here = neighbours(topic, here).next
        ) {
          walked.push(here.slug);
        }
        expect(walked).toEqual(parts.map((one) => one.slug));
      }
    }),
  );
  const topic = { lesson: lesson([part("one", "One", true)]) };
  expect(neighbours(topic, part("two", "Two", false))).toEqual({
    previous: undefined,
    next: undefined,
  });
  expect(neighbours(topic, undefined)).toEqual({ previous: undefined, next: undefined });
});

test("every part but the first has a page of its own, numbered by its place in the lesson (C5)", () => {
  fc.assert(
    fc.property(path, (topics) => {
      for (const topic of topics) {
        const { parts } = topic.lesson;
        expect(pageOf(topic, undefined)).toBeNull();
        expect(parts.map((one) => pageOf(topic, one)?.number)).toEqual(
          parts.map((_, at) => (at === 0 ? undefined : at + 1)),
        );
        for (const one of parts.slice(1)) expect(pageOf(topic, one)?.part).toBe(one);
      }
    }),
  );
});
