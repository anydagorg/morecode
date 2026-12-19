/** What the line says of the order while topics are hidden: their order would give them away. */
export const EASIEST_FIRST = "easiest first";

/** "1 problem", "12 problems". */
export const problemsCount = (n: number) => `${n} ${n === 1 ? "problem" : "problems"}`;

/**
 * The line above the list, the only place the list's count is said: "20 problems · 14 solved · by
 * topic, easiest first", "3 of 20 problems · …" while filtered, "3 starred · …" with Starred only.
 * `shown` is what the set and the order give, `found` what the filters keep of it.
 */
export function countLine(
  found: number,
  shown: number,
  solved: number,
  starred: boolean,
  blind: boolean,
): string {
  const of = starred
    ? `${found} starred`
    : found === shown
      ? problemsCount(found)
      : `${found} of ${problemsCount(shown)}`;
  return `${of} · ${solved} solved · ${blind ? EASIEST_FIRST : "by topic, easiest first"}`;
}
