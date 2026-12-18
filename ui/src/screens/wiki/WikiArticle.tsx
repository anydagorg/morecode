import { FileQuestion } from "lucide-react";
import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";
import { ApiError, type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { EmptyState, ErrorState, Loading } from "../../shell/states";
import { useLoad } from "../../shell/useLoad";
import { DIFFICULTIES, STATUSES } from "../problems/filters";
import { problemPath, STATUS_ICONS } from "../problems/ProblemTable";
import { Markdown } from "../workspace/Markdown";
import { Beside } from "./Beside";
import { findSection } from "./links";
import { ReadMark } from "./ReadMark";
import { WikiLink } from "./WikiLink";

type Page = Schemas["WikiPage"];

/** Reads one page: a lesson's part, the Lesson tab and the panel beside a problem share it. */
export function useWikiPage(slug: string) {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) =>
      unwrap(await api.client.GET("/api/wiki/{slug}", { params: { path: { slug } }, signal })),
    [api, slug],
  );
  return useLoad(load);
}

export type WikiPageLoad = ReturnType<typeof useWikiPage>;

function Problems({ page, problems }: { page: string; problems: Page["problems"] }) {
  if (problems.length === 0) return null;
  return (
    <section aria-labelledby="mc-wiki-problems">
      <h2 id="mc-wiki-problems">Problems</h2>
      <ul className="mc-wiki-problems">
        {problems.map((problem) => {
          const Status = STATUS_ICONS[problem.status];
          return (
            <li key={problem.slug}>
              <span className={`mc-status-${problem.status}`} title={STATUSES[problem.status]}>
                <Status aria-hidden="true" />
                <span className="mc-sr-only">{STATUSES[problem.status]}</span>
              </span>
              <Link to={problemPath(problem.slug, { from: "wiki", page })}>{problem.title}</Link>
              <span className={`mc-difficulty-${problem.difficulty}`}>
                {DIFFICULTIES[problem.difficulty]}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Backlinks({ pages }: { pages: Page["backlinks"] }) {
  if (pages.length === 0) return null;
  return (
    <section aria-labelledby="mc-wiki-backlinks">
      <h2 id="mc-wiki-backlinks">Linked from</h2>
      <ul>
        {pages.map((page) => (
          <li key={page.slug}>
            <WikiLink slug={page.slug}>{page.title}</WikiLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A page that is still read, or could not be: "No such page" for a slug no pack has. */
export function PageNotReady({ load }: { load: WikiPageLoad }) {
  if (load.status === "error") {
    const { error } = load;
    return error instanceof ApiError && error.code === "unknown_page" ? (
      <EmptyState icon={FileQuestion} title="No such page">
        <p>{error.message}</p>
      </EmptyState>
    ) : (
      <ErrorState title="Could not open the page" error={error} onRetry={load.reload} />
    );
  }
  return <Loading />;
}

/**
 * Once the page in `body` is drawn (`ready`), focuses the heading that `hash` names and scrolls it
 * to the top: of `scrollRoot` when the page is in a box of its own, so that the window stays where
 * it is. `nonce` changes on each visit to the same page, so following the same link again scrolls
 * there again.
 */
export function useSection(
  body: RefObject<HTMLElement | null>,
  ready: boolean,
  hash: string,
  nonce?: string | number,
  scrollRoot?: RefObject<HTMLElement | null>,
) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: each `nonce` is a new visit to the page.
  useLayoutEffect(() => {
    const heading = ready && body.current && findSection(body.current, hash);
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    const panel = scrollRoot?.current;
    if (panel) {
      // Only the panel scrolls: the problem and the code stay where they are.
      panel.scrollTop =
        heading.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
    } else {
      // jsdom has no scrollIntoView.
      heading.scrollIntoView?.({ block: "start" });
    }
  }, [ready, hash, nonce, scrollRoot]);
}

/**
 * One wiki page as a whole, with its problems, backlinks and read mark: the panel beside a problem
 * shows it, and Learn shows a page that is in no lesson with it. A lesson draws its parts with
 * `LessonPart` instead. Mount it afresh for each slug, so it starts at its top.
 *
 * `hash` names a heading to focus and scroll to; `scrollRoot` is the box to scroll when the page is
 * in a panel, so that the window stays where it is. `nonce` changes on each visit to the same page,
 * so following the same link again scrolls there again.
 */
export function WikiArticle({
  load,
  hash = "",
  nonce,
  scrollRoot,
}: {
  load: WikiPageLoad;
  hash?: string;
  nonce?: string | number;
  scrollRoot?: RefObject<HTMLElement | null>;
}) {
  const body = useRef<HTMLDivElement>(null);
  useSection(body, load.status === "ready", hash, nonce, scrollRoot);

  if (load.status !== "ready") return <PageNotReady load={load} />;
  const page = load.data;
  return (
    <>
      <h1 className="mc-wiki-title">{page.title}</h1>
      <div ref={body}>
        <Markdown text={page.markdown} images={page.images} visuals={page.visuals} />
      </div>
      <Problems page={page.slug} problems={page.problems} />
      <Backlinks pages={page.backlinks} />
      <footer className="mc-wiki-end">
        <ReadMark key={page.slug} page={page} />
        <Beside page={page} />
      </footer>
    </>
  );
}
