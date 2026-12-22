import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { anchored, layRows, type RowLayout } from "./rowLayout";

/**
 * The rows' heights at one width and text size. They are kept while the page lives, so that the list
 * is found again exactly where it was left.
 */
let measured: { readonly key: string; readonly heights: Map<string, number> } = {
  key: "",
  heights: new Map(),
};

/**
 * Where the list's rows are, from the heights of those drawn so far. It measures the rows after each
 * draw and when the list's width changes, and scrolls the list so that the row at the top of the
 * view does not move when the rows above it turn out higher or lower than they counted.
 */
export function useRowLayout(
  box: RefObject<HTMLElement | null>,
  slugs: readonly string[],
  /** The theme's row height: what a row counts as before any is measured. */
  rowHeight: number,
  scrollTop: number,
  setScrollTop: (scrollTop: number) => void,
): RefObject<RowLayout> {
  const [, redraw] = useState(0);
  const layout = useRef<RowLayout>(null as unknown as RowLayout);
  layout.current = layRows(slugs, measured.heights, rowHeight);
  /** Where to scroll once the rows are drawn where `layout` now has them. */
  const pending = useRef<number | null>(null);

  const measure = useCallback(() => {
    const view = box.current;
    if (!view) return;
    const key = `${view.clientWidth}/${rowHeight}`;
    const first = measured.heights.size === 0;
    const heights = key === measured.key ? measured.heights : new Map<string, number>();
    let changed = false;
    for (const row of view.querySelectorAll<HTMLElement>("tr[data-position]")) {
      const slug = slugs[Number(row.dataset.position)];
      const { height } = row.getBoundingClientRect();
      // A page that is not laid out (a test's) has no heights.
      if (slug === undefined || height === 0) continue;
      if (Math.abs((heights.get(slug) ?? 0) - height) < 0.01) continue;
      heights.set(slug, height);
      changed = true;
    }
    if (!changed) return;
    measured = { key, heights };
    const after = layRows(slugs, heights, rowHeight);
    // The first heights ever only say how long the list is: there was no row to hold in place.
    const top = first ? scrollTop : anchored(view.scrollTop, layout.current, after);
    if (first || Math.abs(top - view.scrollTop) > 0.5) {
      pending.current = top;
      setScrollTop(top);
    }
    redraw((times) => times + 1);
  }, [box, slugs, rowHeight, scrollTop, setScrollTop]);

  // After every draw: which rows are drawn, and what is in them, may have changed.
  useLayoutEffect(() => {
    if (pending.current !== null && box.current) box.current.scrollTop = pending.current;
    pending.current = null;
    measure();
  });

  const latest = useRef(measure);
  latest.current = measure;
  useEffect(() => {
    // jsdom has none.
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => latest.current());
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [box]);

  return layout;
}
