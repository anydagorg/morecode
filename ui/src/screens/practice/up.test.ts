import fc from "fast-check";
import { expect, test } from "vitest";
import { parseFilters } from "../problems/filters";
import { placeAt, problemUp, screenUp } from "./up";

test("on the screen: the topic goes first, then the search and filters, then nothing", () => {
  const search = "set=blind-75&view=roadmap&roadmap=neetcode&text=sum&difficulty=hard&topic=Stack";
  const first = screenUp(search);
  expect(first).toBe("set=blind-75&view=roadmap&roadmap=neetcode&text=sum&difficulty=hard");
  const second = screenUp(first as string);
  expect(second).toBe("set=blind-75&view=roadmap&roadmap=neetcode");
  expect(screenUp(second as string)).toBeNull();
});

test("the bare set, with or without a set, has nothing to go up from", () => {
  expect(screenUp("")).toBeNull();
  expect(screenUp("view=roadmap")).toBeNull();
  expect(screenUp("set=blind-75")).toBeNull();
});

test("a topic alone on the List goes to the List of the set", () => {
  expect(screenUp("set=blind-75&topic=Sliding+Window")).toBe("set=blind-75");
  expect(screenUp("topic=Stack")).toBe("");
});

test("any address reaches the bare set in at most two steps, and each step removes something", () => {
  const word = fc.constantFrom("a", "sum", "Stack", "blind-75", "x y");
  fc.assert(
    fc.property(
      fc.record({
        set: fc.option(word, { nil: undefined }),
        view: fc.boolean(),
        roadmap: fc.option(word, { nil: undefined }),
        text: fc.option(word, { nil: undefined }),
        difficulty: fc.subarray(["easy", "medium", "hard"]),
        topic: fc.option(word, { nil: undefined }),
        status: fc.option(fc.constantFrom("todo", "solved", "review"), { nil: undefined }),
        starred: fc.boolean(),
      }),
      (parts) => {
        const params = new URLSearchParams();
        if (parts.set) params.set("set", parts.set);
        if (parts.view) params.set("view", "roadmap");
        if (parts.roadmap) params.set("roadmap", parts.roadmap);
        if (parts.text) params.set("text", parts.text);
        for (const one of parts.difficulty) params.append("difficulty", one);
        if (parts.topic) params.set("topic", parts.topic);
        if (parts.status) params.set("status", parts.status);
        if (parts.starred) params.set("starred", "true");
        let at: string | null = params.toString();
        for (let step = 0; step < 3 && at !== null; step += 1) {
          const next: string | null = screenUp(at);
          if (next !== null) {
            const before = parseFilters(new URLSearchParams(at));
            const after = parseFilters(new URLSearchParams(next));
            // The set stays; something goes.
            expect(after.set).toBe(before.set);
            expect(next).not.toBe(at);
            expect(next.length).toBeLessThan(at.length);
          }
          at = next;
        }
        expect(at).toBeNull();
      },
    ),
  );
});

test("a problem opened from the List goes up to the place, when that is its set's", () => {
  const place = "set=blind-75&topic=Sliding+Window&difficulty=hard";
  expect(problemUp("?set=blind-75", place)).toBe(place);
  expect(problemUp("?set=", "")).toBe("");
  expect(problemUp("?set=other", place)).toBeNull();
});

test("a problem opened from a roadmap topic goes up to the place at that topic, or to the roadmap", () => {
  const origin = "?from=roadmap&roadmap=neetcode&topic=Sliding+Window&in=blind-75";
  const place = "set=blind-75&view=roadmap&topic=Sliding+Window";
  expect(problemUp(origin, place)).toBe(place);
  expect(problemUp(origin, "set=blind-75&view=roadmap&roadmap=neetcode&topic=Sliding+Window")).toBe(
    "set=blind-75&view=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
  // The place has moved on since: the roadmap at the topic it was opened from, in its set.
  expect(problemUp(origin, "view=roadmap&topic=Stack")).toBe(
    "set=blind-75&view=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
  expect(problemUp(origin, "difficulty=hard")).toBe(
    "set=blind-75&view=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
  // The same topic in another set is not the place it came from.
  expect(problemUp(origin, "view=roadmap&topic=Sliding+Window")).toBe(
    "set=blind-75&view=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
  // Opened within All problems, it goes back there.
  const all = "?from=roadmap&roadmap=neetcode&topic=Sliding+Window";
  expect(problemUp(all, "view=roadmap&topic=Sliding+Window")).toBe(
    "view=roadmap&topic=Sliding+Window",
  );
  expect(problemUp(all, place)).toBe("view=roadmap&roadmap=neetcode&topic=Sliding+Window");
});

test("a problem opened from elsewhere has no place of its own to go up to", () => {
  expect(problemUp("?from=wiki&page=sliding-window", "view=roadmap")).toBeNull();
  expect(problemUp("?from=progress", "")).toBeNull();
  expect(problemUp("?from=review", "")).toBeNull();
  expect(problemUp("", "")).toBeNull();
});

test("the place at a topic keeps the set, the view and the roadmap, and drops the rest", () => {
  const place = "set=blind-75&view=roadmap&roadmap=neetcode&text=sum&difficulty=hard&topic=Stack";
  expect(placeAt(place, "Sliding Window", true)).toBe(
    "set=blind-75&view=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
  // A set that does not hold the problem: its topic among all problems.
  expect(placeAt(place, "Sliding Window", false)).toBe(
    "view=roadmap&roadmap=neetcode&topic=Sliding+Window",
  );
  expect(placeAt("", "Stack", true)).toBe("topic=Stack");
});
