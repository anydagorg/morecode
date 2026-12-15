import { expect, test } from "vitest";
import type { Schemas } from "../../api/client";
import { figures, listTitle, progressLine, rowsOf, type Subject } from "./rows";

const subject = (problems: number, solved = 0): Subject => ({
  id: "s",
  title: "S",
  packs: ["p"],
  roadmaps: ["r"],
  topics: 2,
  pages: 3,
  problems,
  solved,
});

const page = (slug: string, topics: string[], overview: string | null = null) => ({
  ...{ slug, pack: "p", subject: "s", title: `${slug} page`, topics, overview },
});

/** A roadmap with the topics given, by name, order and counts; nothing else is read. */
const roadmap = (topics: [string, number, number, number][]) =>
  ({
    id: "r",
    title: "The road",
    topics: topics.map(([name, order, solved, total]) => ({ name, order, solved, total })),
  }) as unknown as Schemas["Roadmap"];

test("a subject's line names its topics and problems, or its lessons", () => {
  expect(figures(subject(1, 1))).toBe("2 topics · 1 problem · 1 solved");
  expect(figures({ ...subject(0), topics: 0, pages: 1 })).toBe("1 lesson");
  expect(progressLine(subject(4, 1))).toBe("1 of 4 problems solved");
  expect(progressLine(subject(0))).toBe("3 lessons");
});

test("the list's heading says what is listed", () => {
  const road = roadmap([]);
  expect(listTitle(subject(1), road)).toBe("Topics, in roadmap order");
  expect(listTitle(subject(1), null)).toBe("Topics");
  expect(listTitle(subject(0), road)).toBe("The road");
  expect(listTitle(subject(0), null)).toBe("Lessons");
});

test("the basics first, then the roadmap's order, then the topics no roadmap has", () => {
  const pages = [
    page("late", ["Late"]),
    page("b", ["B"], "Read me first"),
    page("intro", []),
    page("a", ["A"]),
  ];
  const road = roadmap([
    ["A", 1, 0, 2],
    ["B", 0, 1, 1],
    ["C", 2, 0, 0],
  ]);
  const rows = rowsOf(subject(3), road, pages);
  expect(rows.map((row) => [row.number, row.name, row.to, row.problems])).toEqual([
    ["01", "Basics", "/learn/intro", null],
    ["02", "B", "/learn/b", { solved: 1, total: 1 }],
    ["03", "A", "/learn/a", { solved: 0, total: 2 }],
    // No page: the topic on the roadmap.
    [
      "04",
      "C",
      { pathname: "/learn", search: "?subject=s&view=roadmap&roadmap=r&topic=C" },
      { solved: 0, total: 0 },
    ],
    ["05", "Late", "/learn/late", null],
  ]);
  // A subject without problems lists lessons by their overview's title, and measures none.
  const lessons = rowsOf(subject(0), road, pages);
  expect(lessons.map((row) => [row.name, row.kind, row.problems])).toEqual([
    ["Basics", "Lesson", null],
    ["b page", "Lesson", null],
    ["A", "Lesson", null],
    ["C", "Lesson", null],
    ["Late", "Lesson", null],
  ]);
});
