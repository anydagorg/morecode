import type { Schemas } from "../api/client";

export function thousand(): Schemas["ProblemSummary"][] {
  const words = ["Binary", "Tree", "Sum", "Window", "Median", "Path", "Merge", "Interval"];
  const word = (i: number) => words[i % words.length] ?? "";
  return Array.from({ length: 1000 }, (_, i) => ({
    slug: `problem-${i}`,
    pack: "starter",
    title: `${word(i)} ${word(i * 7 + 3)} ${i}`,
    difficulty: (["easy", "medium", "hard"] as const)[i % 3] ?? "easy",
    topics: [word(i * 3)],
    status: (["todo", "attempted", "solved"] as const)[i % 3] ?? "todo",
    starred: i % 11 === 0,
    best_runtime_ns: i % 3 === 2 ? i * 1000 : null,
  }));
}
