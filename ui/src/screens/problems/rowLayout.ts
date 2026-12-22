/*
 * Where the rows of the problem list are (docs/architecture/ui.md, "Problems"). Only the rows in
 * view are drawn, and a row is as high as its name and its topics need (C1), so a row's height is
 * known once it has been drawn at the list's width; until then it counts as the average of those
 * that have.
 */

export interface RowLayout {
  /** The height of all rows. */
  readonly total: number;
  /** Where a row starts, from the top of the first; the number of rows gives `total`. */
  readonly top: (row: number) => number;
  /** The row at `y`: the first above the list, the last under it, 0 for an empty one. */
  readonly at: (y: number) => number;
}

/** The average of the heights known, or `fallback` for none. */
export function averageHeight(heights: ReadonlyMap<string, number>, fallback: number): number {
  if (heights.size === 0) return fallback;
  let sum = 0;
  for (const height of heights.values()) sum += height;
  return sum / heights.size;
}

export function layRows(
  slugs: readonly string[],
  heights: ReadonlyMap<string, number>,
  fallback: number,
): RowLayout {
  const unknown = averageHeight(heights, fallback);
  const tops = new Float64Array(slugs.length + 1);
  let total = 0;
  slugs.forEach((slug, row) => {
    tops[row] = total;
    total += heights.get(slug) ?? unknown;
  });
  tops[slugs.length] = total;
  const top = (row: number) => tops[Math.max(0, Math.min(row, slugs.length))] ?? 0;
  const at = (y: number) => {
    // The last row that starts at or before `y`.
    let low = 0;
    let high = Math.max(0, slugs.length - 1);
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (top(middle) <= y) low = middle;
      else high = middle - 1;
    }
    return low;
  };
  return { total, top, at };
}

/**
 * Where the list is to be scrolled so that the row at the top of the view stays there when the
 * heights turn out to be `after`'s and not `before`'s.
 */
export function anchored(scrollTop: number, before: RowLayout, after: RowLayout): number {
  const row = before.at(scrollTop);
  const height = after.top(row + 1) - after.top(row);
  return after.top(row) + Math.max(0, Math.min(scrollTop - before.top(row), height));
}
