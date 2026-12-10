export interface DiffLine {
  readonly kind: "same" | "removed" | "added";
  readonly text: string;
}

/** The longest-common-subsequence table is no larger than this; past it, nothing is matched. */
const CELLS = 4_000_000;

/** The lines to remove from `before` and add to make `after`. */
export function diffLines(before: readonly string[], after: readonly string[]): DiffLine[] {
  const shortest = Math.min(before.length, after.length);
  let start = 0;
  while (start < shortest && before[start] === after[start]) start += 1;
  let end = 0;
  while (
    end < shortest - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end += 1;
  const a = before.slice(start, before.length - end);
  const b = after.slice(start, after.length - end);

  const same = (text: string): DiffLine => ({ kind: "same", text });
  const removed = (text: string): DiffLine => ({ kind: "removed", text });
  const added = (text: string): DiffLine => ({ kind: "added", text });

  const middle: DiffLine[] = [];
  let i = 0;
  let j = 0;
  if (a.length * b.length <= CELLS) {
    // `length[i * width + j]` is the longest common subsequence of `a` from i and `b` from j.
    const width = b.length + 1;
    const length = new Uint32Array((a.length + 1) * width);
    const at = (row: number, column: number) => length[row * width + column] as number;
    for (let row = a.length - 1; row >= 0; row -= 1) {
      for (let column = b.length - 1; column >= 0; column -= 1) {
        length[row * width + column] =
          a[row] === b[column]
            ? at(row + 1, column + 1) + 1
            : Math.max(at(row + 1, column), at(row, column + 1));
      }
    }
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        middle.push(same(a[i] as string));
        i += 1;
        j += 1;
      } else if (at(i + 1, j) >= at(i, j + 1)) {
        middle.push(removed(a[i] as string));
        i += 1;
      } else {
        middle.push(added(b[j] as string));
        j += 1;
      }
    }
  }
  return [
    ...before.slice(0, start).map(same),
    ...middle,
    ...a.slice(i).map(removed),
    ...b.slice(j).map(added),
    ...before.slice(before.length - end).map(same),
  ];
}

/** A value as lines worth comparing: one element of a list, or one entry of an object, each. */
export function valueLines(value: unknown): string[] {
  const text = (one: unknown) => JSON.stringify(one) ?? "null";
  if (Array.isArray(value) && value.length > 0) {
    return ["[", ...value.map((one) => `  ${text(one)},`), "]"];
  }
  if (typeof value === "string") return value.split("\n");
  return [text(value)];
}
