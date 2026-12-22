/** "1 problem", "12 problems". */
export const problemsCount = (n: number) => `${n} ${n === 1 ? "problem" : "problems"}`;

/**
 * The count beside the title, the only place it is said: "152 problems · 48 solved", "75 of 152
 * problems · 30 solved" with a set or another filter, "3 starred · …" with Starred only. `found` is
 * what the filters keep of `all`, and `solved` how many of the set's problems, or of all, are solved.
 */
export function countLine(found: number, all: number, solved: number, starred: boolean): string {
  const of = starred
    ? `${found} starred`
    : found === all
      ? problemsCount(found)
      : `${found} of ${problemsCount(all)}`;
  return `${of} · ${solved} solved`;
}
