/*
 * The jump box's matching, and the problem list it searches (M11; docs/design/mvp.md, "The jump
 * box"; docs/architecture/ui.md, "The jump box"). Names only: a title matches when it is the name
 * typed, when every word typed starts a word of it, or when the title holds the text as it was
 * typed. The problem left half done comes first when it matches (B2), then an exact name, then word
 * starts, then the titles that only hold the text, and at most eight in all.
 */
import type { Api, Schemas } from "../api/client";
import { onBlindChange } from "../blind";
import { nameOf } from "../screens/problems/filters";

type Problem = Schemas["ProblemSummary"];

/** Ctrl K, or Cmd K: the key that opens the jump box. */
export const isJumpKey = (event: KeyboardEvent): boolean =>
  !event.isComposing &&
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  !event.shiftKey &&
  event.key.toLowerCase() === "k";

/** How many problems the jump box shows at once. */
export const MAX_RESULTS = 8;

/**
 * The problems whose names match `query`: the one left half done (`halfDone`, its slug) first when
 * it is among them, then an exact name, then word starts, then the titles that only hold the text,
 * at most `MAX_RESULTS`; with nothing typed, every problem matches, in the server's order. The order
 * within each group is the server's.
 */
export function jumpResults(
  problems: readonly Problem[],
  query: string,
  halfDone?: string,
): Problem[] {
  const matched = matching(problems, query);
  const at = halfDone === undefined ? -1 : matched.findIndex(({ slug }) => slug === halfDone);
  const first = matched[at];
  const ordered = at <= 0 || !first ? matched : [first, ...matched.toSpliced(at, 1)];
  return ordered.slice(0, MAX_RESULTS);
}

/** Every problem whose name matches `query`, in the order `jumpResults` gives them. */
function matching(problems: readonly Problem[], query: string): readonly Problem[] {
  const asked = query.trim().replace(/\s+/g, " ");
  if (asked === "") return problems;
  const wanted = nameOf(asked);
  const exact: Problem[] = [];
  const starts: Problem[] = [];
  const holding: Problem[] = [];
  for (const problem of problems) {
    const name = nameOf(problem.title);
    const everyWordStarts =
      wanted.words.length > 0 &&
      wanted.words.every((token) => name.words.some((word) => word.startsWith(token)));
    if (name.title === wanted.title) exact.push(problem);
    else if (everyWordStarts) starts.push(problem);
    else if (name.title.includes(wanted.title)) holding.push(problem);
  }
  return [...exact, ...starts, ...holding];
}

/*
 * The problems the jump box read last, once per `Api`, in the server's own order: the next time it
 * opens it shows them at once, and reads them again behind what it shows. (Problems reads them in
 * path order, which groups them by topic, so it does not leave its list here.) Switching the hidden topics drops them: what each problem may show (`topics_hidden`) has changed,
 * and a topic must not flash on a row before the fresh list comes in.
 */
const known = new WeakMap<Api, readonly Problem[]>();
const watched = new WeakSet<Api>();

export function cachedProblems(api: Api): readonly Problem[] | undefined {
  return known.get(api);
}

export function rememberProblems(api: Api, problems: readonly Problem[]): void {
  if (!watched.has(api)) {
    watched.add(api);
    onBlindChange(api, () => known.delete(api));
  }
  known.set(api, problems);
}
