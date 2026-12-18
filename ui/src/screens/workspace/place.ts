/*
 * The problem as it was left: its tab, what was unfolded, the scroll positions and the cursor. It
 * is kept for one problem, the last one opened, so that another starts afresh. The draft and the
 * last result are kept elsewhere. See docs/architecture/ui.md#a-problem.
 */
import type { EditorSelection, StateEffect } from "@codemirror/state";
import type { Api } from "../../api/client";
import type { Tab } from "./LeftPane";

export interface EditorPlace {
  readonly selection?: EditorSelection;
  /** CodeMirror's snapshot of where it was scrolled to. */
  readonly scroll?: StateEffect<unknown>;
}

export interface ProblemPlace {
  readonly slug: string;
  tab: Tab;
  /** By tab, and `screen` for the whole screen, which scrolls when the two sides are one column. */
  readonly scroll: Partial<Record<Tab | "screen", number>>;
  /** The numbers of the hints that are unfolded, from 0. */
  readonly hints: Set<number>;
  editor: EditorPlace;
}

const places = new WeakMap<Api, ProblemPlace>();

export function placeOf(api: Api, slug: string): ProblemPlace {
  const kept = places.get(api);
  if (kept?.slug === slug) return kept;
  const fresh: ProblemPlace = {
    slug,
    tab: "question",
    scroll: {},
    hints: new Set(),
    editor: {},
  };
  places.set(api, fresh);
  return fresh;
}

/**
 * Forgets the problem as it was left: the data was cleared or replaced, and its hints unfolded, its
 * tab and its cursor belong to a draft and a progress that are gone.
 */
export function forgetPlace(api: Api): void {
  places.delete(api);
}
