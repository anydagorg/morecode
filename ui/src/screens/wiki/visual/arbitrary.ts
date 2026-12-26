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
  word(20).map((text) => `It is **${text.replaceAll("`", "")}** now`),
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

/** Anywhere: whether two things are drawn on top of each other is for the pack's check to say. */
const spot = fc.record({ x: fc.nat({ max: 680 }), y: fc.nat({ max: 260 }) });
const icon = fc.constantFrom(
  ...["server", "database", "cache", "browser", "phone", "balancer", "queue", "person"],
  ...["file", "table", "clock", "shield", "cdn", "key", "block", "none"],
);
const sceneTag = fc.record({ text: word(16), mark: fc.option(mark) });
const byKey = <T>(keys: string[], one: fc.Arbitrary<T>) =>
  fc.dictionary(fc.constantFrom(...keys), one, { maxKeys: keys.length });
const all = <T>(keys: string[], one: fc.Arbitrary<T>) =>
  fc.record(Object.fromEntries(keys.map((key) => [key, one])));

/** The parts, the wires and both layouts stay from step to step. */
const scenes = fc
  .record({ parts: fc.array(icon, { minLength: 1, maxLength: 6 }), wires: fc.nat({ max: 5 }) })
  .chain((shape) => {
    const parts = shape.parts.map((_, i) => `p${i}`);
    const wires = Array.from({ length: shape.wires }, (_, i) => `w${i}`);
    const layout = fc.record({
      width: fc.integer({ min: 160, max: 680 }),
      height: fc.integer({ min: 40, max: 480 }),
      places: fc
        .tuple(
          ...shape.parts.map((one) =>
            fc.record({
              x: fc.nat({ max: 680 }),
              y: fc.nat({ max: 260 }),
              scale: fc.constantFrom(0.5, 1),
              size: one === "block" ? spot : fc.constant(null),
              beside: fc.boolean(),
              badge: spot,
              value: spot,
            }),
          ),
        )
        .map((places) => Object.fromEntries(places.map((place, i) => [`p${i}`, place]))),
      routes: all(
        wires,
        fc.record({ points: fc.array(spot, { minLength: 2, maxLength: 5 }), label: spot }),
      ),
    });
    return fc
      .record({
        wide: layout,
        narrow: fc.option(layout),
        parts: fc.tuple(
          ...shape.parts.map((one, i) =>
            fc.record({
              id: fc.constant(`p${i}`),
              icon: fc.constant(one),
              name: fc.option(word(24)),
              note: fc.option(word(24)),
              number: fc.option(fc.nat({ max: 9 })),
              caches: fc.boolean(),
              big: fc.boolean(),
            }),
          ),
        ),
        wires: fc.tuple(
          ...wires.map((id) =>
            fc.record({
              id: fc.constant(id),
              label: fc.option(word(24)),
              number: fc.option(fc.nat({ max: 9 })),
              width: fc.option(fc.integer({ min: 1, max: 40 })),
              plain: fc.boolean(),
            }),
          ),
        ),
      })
      .map((fixed) =>
        fc.record({
          kind: fc.constant("scene"),
          ...Object.fromEntries(Object.entries(fixed).map(([key, one]) => [key, fc.constant(one)])),
          marks: marksOf([...parts, ...wires]),
          filled: byKey(parts, fc.nat({ max: 3 })),
          badges: byKey(parts, sceneTag),
          values: byKey(parts, sceneTag),
          back: fc.subarray(wires),
          hidden: fc.constant([]),
          moves: fc.array(
            fc.record({
              along: fc.array(
                fc.record({
                  wire: wires.length ? fc.constantFrom(...wires) : fc.constant(""),
                  back: fc.boolean(),
                }),
                { minLength: 1, maxLength: 3 },
              ),
              tag: fc.option(word(16)),
              round: fc.boolean(),
              ms: fc.option(fc.integer({ min: 300, max: 4000 })),
            }),
            { maxLength: wires.length ? 3 : 0 },
          ),
        }),
      );
  });

const bars = fc.uniqueArray(word(24), { minLength: 1, maxLength: 6 }).map((names) =>
  fc.record({
    kind: fc.constant("bars"),
    bars: fc.tuple(
      ...names.map((name) =>
        fc.record({
          name: fc.constant(name),
          icon: fc.option(icon),
          value: fc.nat({ max: 1000 }),
          text: word(16),
          mark: fc.option(mark),
        }),
      ),
    ),
  }),
);

const records = fc
  .record({
    cols: fc.uniqueArray(word(6), { minLength: 2, maxLength: 5 }),
    rows: fc.integer({ min: 1, max: 8 }),
  })
  .map(({ cols, rows }) =>
    fc.record({
      kind: fc.constant("records"),
      cols: fc.constant(cols),
      rows: exactly(exactly(cell, cols.length), rows),
      focus: fc.option(fc.nat({ max: cols.length - 1 })),
      marks: marksOf(indices(rows)),
      notes: byKey(indices(rows), word(16)),
    }),
  );

const rings = fc.integer({ min: 1, max: 12 }).map((count) => {
  const at = fc.nat({ max: 99 });
  const id = fc.constantFrom(...indices(count));
  return fc.record({
    kind: fc.constant("ring"),
    size: fc.constant(100),
    nodes: fc.constant(
      indices(count).map((n) => ({ id: n, name: n, at: Math.floor((Number(n) * 100) / count) })),
    ),
    keys: fc.array(fc.record({ at, to: fc.option(at) }), { maxLength: 4 }),
    arcs: fc.array(fc.record({ from: at, to: at, mark }), { maxLength: 8 }),
    marks: marksOf(indices(count)),
    gone: fc.uniqueArray(id),
    hidden: fc.uniqueArray(id),
    title: fc.option(word(12)),
    note: fc.option(word(20)),
  });
});

/** Each line ends at the right, or at the top far enough from the others. */
const curves = fc.uniqueArray(word(12), { minLength: 1, maxLength: 6 }).map((names) =>
  fc.record({
    kind: fc.constant("curves"),
    across: fc.record({ name: word(12), most: fc.constant(names.length) }),
    up: fc.record({ name: word(12), most: fc.constant(100) }),
    lines: fc.tuple(
      ...names.map((name, i) =>
        fc.record({
          name: fc.constant(name),
          points: fc
            .tuple(fc.nat({ max: 100 }), fc.nat({ max: 100 }), fc.boolean())
            .map(([from, to, leaves]) => [
              { x: 0, y: from },
              leaves ? { x: i + 1, y: 100 } : { x: names.length, y: to },
            ]),
          mark: fc.option(mark),
        }),
      ),
    ),
  }),
);

/** Everything inside its axes, which may begin below 0, and the same axes and groups in every step;
 * no labels, which `pack check` keeps apart. */
const plots = fc
  .record({
    from: fc.tuple(fc.integer({ min: -20, max: 0 }), fc.integer({ min: -20, max: 0 })),
    span: fc.tuple(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 40 })),
    equal: fc.boolean(),
    groups: fc.uniqueArray(word(16), { maxLength: 3 }),
  })
  .map(({ from: [x0, y0], span: [sx, sy], equal, groups }) => {
    const across = { name: "x", from: x0, to: x0 + sx };
    const up = { name: "y", from: y0, to: y0 + (equal ? sx : sy) };
    const spot = fc.record({
      x: fc.double({ min: across.from, max: across.to, noNaN: true }),
      y: fc.double({ min: up.from, max: up.to, noNaN: true }),
    });
    const group = groups.length ? fc.option(fc.constantFrom(...groups)) : fc.constant(null);
    return fc.record({
      kind: fc.constant("plot"),
      across: fc.record({
        name: word(20),
        from: fc.constant(across.from),
        to: fc.constant(across.to),
      }),
      up: fc.record({ name: word(20), from: fc.constant(up.from), to: fc.constant(up.to) }),
      equal: fc.constant(equal),
      groups: fc.constant(groups),
      points: fc.array(
        fc
          .tuple(spot, group, fc.boolean(), fc.option(mark))
          .map(([{ x, y }, group, big, mark]) => ({ x, y, group, label: null, big, mark })),
        { maxLength: 24 },
      ),
      lines: fc.array(
        fc
          .tuple(fc.array(spot, { minLength: 3, maxLength: 12 }), fc.boolean(), fc.boolean())
          .chain(([points, dashed, closed]) =>
            fc.record({
              points: fc.constant(points),
              name: fc.constant(null),
              dashed: fc.constant(dashed),
              closed: fc.constant(closed),
              arrow: closed ? fc.constant(false) : fc.boolean(),
              mark: fc.option(mark),
            }),
          ),
        { minLength: 1, maxLength: 6 },
      ),
      areas: fc.array(
        fc.record({ points: fc.array(spot, { minLength: 3, maxLength: 8 }), group }),
        { maxLength: 4 },
      ),
    });
  });

const names = (shape: { rows: number; cols: number; names: [boolean, boolean] }) =>
  fc.record({
    rows: shape.names[0] ? exactly(word(8), shape.rows) : fc.constant([] as string[]),
    cols: shape.names[1] ? exactly(word(8), shape.cols) : fc.constant([] as string[]),
  });

/** The grids, their titles, names and keys stay from step to step; the numbers, the window and the
 * marks do not. A mark is on a cell that is there. */
const matrices = fc
  .array(
    fc.record({
      rows: fc.integer({ min: 1, max: 8 }),
      cols: fc.integer({ min: 1, max: 8 }),
      title: fc.option(word(16)),
      names: fc.tuple(fc.boolean(), fc.boolean()),
      key: fc.option(fc.record({ low: word(6), high: word(6) })),
    }),
    { minLength: 1, maxLength: 3 },
  )
  .chain((shapes) =>
    fc.tuple(...shapes.map((shape) => fc.tuple(fc.constant(shape), names(shape)))).map((fixed) => {
      const grids = fixed.map(([shape, named]) => {
        const keys = indices(shape.rows).flatMap((i) =>
          indices(shape.cols).map((j) => `${i},${j}`),
        );
        const spot = fc.record({
          row: fc.nat({ max: shape.rows - 1 }),
          col: fc.nat({ max: shape.cols - 1 }),
        });
        return exactly(
          exactly(
            fc.option(
              fc.record({
                shade: fc.double({ min: 0, max: 1, noNaN: true }),
                text: fc.option(word(6)),
              }),
            ),
            shape.cols,
          ),
          shape.rows,
        ).chain((cells) => {
          const shown = keys.filter(
            (key) => cells[Number(key.split(",")[0])]?.[Number(key.split(",")[1])],
          );
          return fc.record({
            title: fc.constant(shape.title),
            rows: fc.constant(named.rows),
            cols: fc.constant(named.cols),
            cells: fc.constant(cells),
            window: fc.option(
              fc.tuple(spot, spot, fc.boolean()).map(([a, b, broken]) => ({
                row: Math.min(a.row, b.row),
                col: Math.min(a.col, b.col),
                rows: Math.abs(a.row - b.row) + 1,
                cols: Math.abs(a.col - b.col) + 1,
                broken,
              })),
            ),
            marks: shown.length ? marksOf(shown) : fc.constant({}),
            key: fc.constant(shape.key),
          });
        });
      });
      return fc.record({
        kind: fc.constant("matrix"),
        grids: fc.tuple(...grids),
        signs: fc.constant(
          fixed.slice(1).map((_, i) => ["×", "∗", "=", "→", "+"][i % 5] as string),
        ),
      });
    }),
  );

const system = fc.oneof(
  scenes,
  bars,
  records,
  rings,
  curves,
  plots,
  matrices,
) as unknown as fc.Arbitrary<fc.Arbitrary<Picture>>;
const pictures = fc.oneof(
  arrays,
  rows,
  tables,
  graphs,
  system as unknown as typeof graphs,
) as fc.Arbitrary<fc.Arbitrary<Picture>>;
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

/** An animation without code. */
export const plainPlayer: fc.Arbitrary<Schemas["VisualPlayer"]> = system.chain((one) =>
  fc.record({
    code: fc.constant(null),
    steps: fc.array(
      fc.record({
        say: caption,
        lines: fc.constant([]),
        facts: fc.constant([]),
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
      note: fc.option(word(120)),
    }),
    { minLength: 1, maxLength: 3 },
  ),
});
