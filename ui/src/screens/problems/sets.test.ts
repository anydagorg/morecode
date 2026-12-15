import fc from "fast-check";
import { expect, test } from "vitest";
import { createApi, type Schemas, unwrap } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { index, inSet, NO_FILTERS, search } from "./filters";
import { holds, moved, type ProblemSet } from "./sets";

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

/** One of the user's sets holding `slugs`, of which no pack has those in `gone`. */
function set(slugs: readonly string[], gone: ReadonlySet<string> = new Set()): ProblemSet {
  const tally = { total: 0, solved: 0 };
  return {
    id: "my-1",
    pack: null,
    title: "Mine",
    description: "",
    counts: { total: 0, solved: 0, attempted: 0, easy: tally, medium: tally, hard: tally },
    sections: [
      {
        title: null,
        problems: slugs.flatMap((name, position) =>
          gone.has(name) ? [] : { ...summary(name), position },
        ),
      },
    ],
    missing: slugs.flatMap((name, position) => (gone.has(name) ? { slug: name, position } : [])),
  };
}

/** The slugs of a set by position, which must run from 0 without gaps. */
function order(of: ProblemSet): string[] {
  const all = [...(of.sections[0]?.problems ?? []), ...of.missing].sort(
    (a, b) => a.position - b.position,
  );
  expect(all.map((one) => one.position)).toEqual(all.map((_, i) => i));
  return all.map((one) => one.slug);
}

test("after any moves, a list's order is the model's: nothing lost, nothing twice", () => {
  const list = fc.uniqueArray(slug, { minLength: 1, maxLength: 8 }).chain((slugs) =>
    fc.record({
      slugs: fc.constant(slugs),
      gone: fc.subarray(slugs),
      moves: fc.array(fc.tuple(fc.constantFrom(...slugs, "absent"), fc.nat(10))),
    }),
  );
  fc.assert(
    fc.property(list, ({ slugs, gone, moves }) => {
      let shown = set(slugs, new Set(gone));
      const model = [...slugs];
      for (const [name, position] of moves) {
        shown = moved(shown, name, position);
        const from = model.indexOf(name);
        if (from >= 0) {
          model.splice(from, 1);
          model.splice(position, 0, name);
        }
        expect(order(shown)).toEqual(model);
      }
      for (const name of slugs) expect(holds(shown, name)).toBe(true);
      expect(holds(shown, "absent")).toBe(false);
    }),
  );
});

test("the mock moves as the page shows a move", async () => {
  const mock = createMockApi();
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  const made = unwrap(await api.client.POST("/api/sets", { body: { title: "Mine" } }));
  const slugs = mock.data.problems.map((problem) => problem.slug);
  let shown: ProblemSet = made;
  for (const name of slugs) {
    const path = { id: made.id, slug: name };
    shown = unwrap(await api.client.PUT("/api/sets/{id}/problems/{slug}", { params: { path } }));
  }
  for (const [name, position] of [
    [slugs[0], 2],
    [slugs[2], 0],
    [slugs[1], 9],
  ] as [string, number][]) {
    const path = { id: made.id, slug: name };
    const answered = unwrap(
      await api.client.PATCH("/api/sets/{id}/problems/{slug}", {
        params: { path },
        body: { position },
      }),
    );
    shown = moved(shown, name, position);
    expect(shown).toEqual(answered);
  }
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
