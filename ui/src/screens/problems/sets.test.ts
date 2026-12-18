import fc from "fast-check";
import { expect, test } from "vitest";
import type { Schemas } from "../../api/client";
import { index, inSet, NO_FILTERS, search } from "./filters";

const slug = fc.stringMatching(/^[a-z]{2,6}$/);

const summary = (name: string): Schemas["ProblemSummary"] => ({
  slug: name,
  pack: "starter",
  title: name.toUpperCase(),
  difficulty: "easy",
  topics: [],
  topics_hidden: false,
  status: "todo",
  starred: false,
  best_runtime_ns: null,
});

test("inside a set, a search finds only its problems, in its order", () => {
  const input = fc.uniqueArray(slug).chain((slugs) =>
    fc.record({
      slugs: fc.constant(slugs),
      chosen: fc.shuffledSubarray([...slugs, "UNKNOWN"]),
      text: fc.constantFrom("", "a", "ab", "zz"),
    }),
  );
  fc.assert(
    fc.property(input, ({ slugs, chosen, text }) => {
      const all = slugs.map((name) => index(summary(name)));
      const found = search(inSet(all, chosen, false), { ...NO_FILTERS, text }).map((p) => p.slug);
      expect(found).toEqual(
        chosen.filter((name) => slugs.includes(name) && (!text || name.includes(text))),
      );
    }),
  );
});
