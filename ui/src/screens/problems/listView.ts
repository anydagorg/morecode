import { placeChanged } from "../placeChange";

/**
 * The Problems list as it was last left. Its set and filters are in the URL hash, its scroll
 * position is not: a problem is opened under Problems, and the Problems tab and the list's own
 * Back bring the list back at that position.
 */
export interface ListView {
  readonly pathname: string;
  /** What follows it, the filters included (`?topic=Trees`). */
  readonly search: string;
  readonly scrollTop: number;
}

let view: ListView = { pathname: "/problems", search: "", scrollTop: 0 };

export const listView = () => view;

export const rememberList = (next: ListView) => {
  view = next;
  placeChanged();
};

/** Back to the list's start: no filters, at the top. */
export const forgetList = () => {
  view = { pathname: "/problems", search: "", scrollTop: 0 };
  placeChanged();
};

/** Where to scroll the list to: where it was left, if this is the same list. */
export const listScroll = (pathname: string, search: string) => {
  const last = listView();
  return last.pathname === pathname && last.search === search ? last.scrollTop : 0;
};
