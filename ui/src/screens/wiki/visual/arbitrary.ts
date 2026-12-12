/* Any visual the server can send: what `pack::validate` lets through (`pack/visual.rs`). */
import fc from "fast-check";
import type { Schemas } from "../../../api/client";

type Picture = Schemas["Picture"];

const mark = fc.constantFrom("now", "open", "done", "bad");
/** One character, so that any number of them fits; nothing a line of text cannot have. */
const character = fc.constantFrom("a", "Z", "7", "é", "日", "∞", "<", "`", "{", "&");
const word = (max: number) => fc.string({ unit: character, minLength: 1, maxLength: max });
const cell = fc.oneof(fc.constant(""), character);
const caption = fc.oneof(
  word(240).map((text) => text.replaceAll("`", "")),
  word(20).map((text) => `Take \`${text.replaceAll("`", "")}\` out`),
);
const marksOf = (keys: string[]) =>
  fc.dictionary(fc.constantFrom(...keys), mark, { maxKeys: keys.length });
/** Two different ones of `keys`; only asked for when there are two. */
const pairOf = (keys: string[]) =>
  fc
    .tuple(
      fc.nat({ max: keys.length - 1 }),
      fc.integer({ min: 1, max: Math.max(1, keys.length - 1) }),
    )
    .map(([i, by]) => ({
      from: keys[i] as string,
      to: keys[(i + by) % keys.length] as string,
    }));
const arrowsOf = (keys: string[], label: fc.Arbitrary<string | null>) =>
  fc.uniqueArray(
    fc
      .tuple(pairOf(keys), fc.record({ label, mark: fc.option(mark) }))
      .map(([ends, how]) => ({ ...ends, ...how })),
    { selector: ({ from, to }) => `${from}-${to}`, maxLength: keys.length > 1 ? 12 : 0 },
  );
const exactly = <T>(one: fc.Arbitrary<T>, length: number) =>
  fc.array(one, { minLength: length, maxLength: length });
const indices = (length: number) => Array.from({ length }, (_, i) => `${i}`);

/** Each gives the pictures of one shape, as the steps of an animation have. */
const arrays = fc.integer({ min: 1, max: 16 }).map((length) => {
  const at = fc.nat({ max: length - 1 });
  return fc.record({
    kind: fc.constant("array"),
    cells: exactly(cell, length),
    window: fc.option(
      fc
        .tuple(at, at, fc.boolean())
        .map(([a, b, broken]) => ({ first: Math.min(a, b), last: Math.max(a, b), broken })),
    ),
    pointers: fc.dictionary(word(8), at, { maxKeys: 4 }),
    marks: marksOf(indices(length)),
  });
});

const rows = fc.integer({ min: 1, max: 16 }).chain((length) =>
  fc.record({ names: exactly(cell, length), top: word(24), below: word(24) }).map((shape) =>
    fc.record({
      kind: fc.constant("row"),
      ...Object.fromEntries(Object.entries(shape).map(([key, one]) => [key, fc.constant(one)])),
      cells: exactly(fc.option(cell), length),
      marks: marksOf(indices(length)),
      arrows: arrowsOf(indices(length), fc.option(word(8))),
    }),
  ),
);

const tables = fc
  .record({
    rows: fc.array(fc.oneof(fc.constant(""), word(3)), { minLength: 1, maxLength: 9 }),
    cols: fc.array(cell, { minLength: 1, maxLength: 12 }),
  })
  .map(({ rows, cols }) => {
    const keys = rows.flatMap((_, i) => cols.map((_, j) => `${i},${j}`));
    return fc.record({
      kind: fc.constant("table"),
      rows: fc.constant(rows),
      cols: fc.constant(cols),
      cells: exactly(exactly(fc.option(cell), cols.length), rows.length),
      marks: marksOf(keys),
      arrows: arrowsOf(keys, fc.constant(null)),
    });
  });

/** The nodes stay from step to step; the edges are each picture's own. */
const graphs = fc
  .record({
    places: fc.uniqueArray(
      fc.record({ x: fc.nat({ max: 7 }), y: fc.nat({ max: 5 }), text: word(4) }),
      { selector: ({ x, y }) => `${x},${y}`, minLength: 1, maxLength: 20 },
    ),
    directed: fc.boolean(),
    called: fc.boolean(),
  })
  .map(({ places, directed, called }) => {
    const nodes = places.map((place, i) => ({ id: `n${i}`, ...place }));
    const ids = nodes.map((node) => node.id);
    // Without arrow heads, two edges that go opposite ways are one.
    const same = ({ from, to }: { from: string; to: string }) =>
      directed ? `${from}-${to}` : [from, to].sort().join("-");
    return fc
      .uniqueArray(pairOf(ids), { selector: same, maxLength: ids.length > 1 ? 30 : 0 })
      .chain((edges) => {
        const keys = [...ids, ...edges.map(({ from, to }) => `${from}-${to}`)];
        return fc.record({
          kind: fc.constant("graph"),
          nodes: fc.constant(nodes),
          edges: fc.constant(edges),
          directed: fc.constant(directed),
          marks: marksOf(keys),
          labels: fc.dictionary(fc.constantFrom(...keys), word(16), { maxKeys: keys.length }),
          calls: called ? fc.array(word(16), { maxLength: 8 }) : fc.constant(null),
        });
      });
  });

const pictures = fc.oneof(arrays, rows, tables, graphs) as fc.Arbitrary<fc.Arbitrary<Picture>>;
export const picture = pictures.chain((one) => one);

const playerOf = (shapes: typeof pictures): fc.Arbitrary<Schemas["VisualPlayer"]> =>
  fc.tuple(fc.array(word(80), { minLength: 1, maxLength: 30 }), shapes).chain(([code, one]) =>
    fc.record({
      code: fc.constant(code.join("\n")),
      steps: fc.array(
        fc.record({
          say: caption,
          lines: fc.uniqueArray(fc.integer({ min: 1, max: code.length }), { minLength: 1 }),
          facts: fc.array(fc.record({ name: word(24), value: word(24) }), { maxLength: 4 }),
          picture: one,
        }),
        { minLength: 2, maxLength: 8 },
      ),
    }),
  );

export const player = playerOf(pictures);
export const graphPlayer = playerOf(graphs as unknown as typeof pictures);

export const still: fc.Arbitrary<Schemas["VisualStill"]> = fc.record({
  caption,
  columns: fc.array(
    fc.record({
      title: fc.option(word(48)),
      pictures: fc.array(picture, { minLength: 1, maxLength: 4 }),
    }),
    { minLength: 1, maxLength: 3 },
  ),
});
