/*
 * Where a card session or a quiz was opened from, kept in its address as a plain query string, as a
 * problem's origin is (`screens/problems/origin.ts`): `?from=cards` for Cards & quizzes, and
 * `?from=wiki&page=<part slug>` for a lesson's part (the same words a problem opened from a lesson
 * uses, so one reading serves both). The session and the quiz name their back after it
 * ("‹ Cards & quizzes", "‹ Caching · lesson"). This file writes them; the screens read them.
 */

export type Opened = { readonly from: "cards" } | { readonly from: "wiki"; readonly page: string };

/** `address` with `origin` added to its query. */
export function openedFrom(address: string, origin: Opened): string {
  const params = new URLSearchParams({ from: origin.from });
  if (origin.from === "wiki") params.set("page", origin.page);
  return `${address}${address.includes("?") ? "&" : "?"}${params}`;
}
