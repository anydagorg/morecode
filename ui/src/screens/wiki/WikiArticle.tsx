import { FileQuestion } from "lucide-react";
import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";
import { ApiError, type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { EmptyState, ErrorState, Loading } from "../../shell/states";
import { useLoad } from "../../shell/useLoad";
import { TopicIcon } from "../../topics/TopicIcon";
import { DIFFICULTIES, STATUSES } from "../problems/filters";
import { problemPath, STATUS_ICONS } from "../problems/ProblemTable";
import { Markdown } from "../workspace/Markdown";
import { findSection } from "./links";
import { WikiLink } from "./WikiLink";

type Page = Schemas["WikiPage"];

function Problems({ problems }: { problems: Page["problems"] }) {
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
              <Link to={problemPath(problem.slug)}>{problem.title}</Link>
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

/**
 * One wiki page, without the screen around it: the Wiki screen draws that, and so does the panel
 * beside a problem. Mount it afresh for each slug, so it starts at its top.
 *
 * `hash` names a heading to focus and scroll to; `scrollRoot` is the box to scroll when the page is
 * in a panel, so that the window stays where it is. `nonce` changes on each visit to the same page,
 * so following the same link again scrolls there again.
 */
export function WikiArticle({
  slug,
  hash = "",
  nonce,
  scrollRoot,
}: {
  slug: string;
  hash?: string;
  nonce?: string | number;
  scrollRoot?: RefObject<HTMLElement | null>;
}) {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) =>
      unwrap(await api.client.GET("/api/wiki/{slug}", { params: { path: { slug } }, signal })),
    [api, slug],
  );
  const result = useLoad(load);
  const body = useRef<HTMLDivElement>(null);
  const ready = result.status === "ready";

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

  if (result.status === "loading") return <Loading />;
  if (result.status === "error") {
    const { error } = result;
    return error instanceof ApiError && error.code === "unknown_page" ? (
      <EmptyState icon={FileQuestion} title="No such page">
        <p>{error.message}</p>
      </EmptyState>
    ) : (
      <ErrorState title="Could not open the page" error={error} onRetry={result.reload} />
    );
  }
  const page = result.data;
  return (
    <>
      <h1 className="mc-ws-title">{page.title}</h1>
      <p className="mc-ws-pills">
        {page.topics.map((topic) => (
          <span key={topic} className="mc-pill">
            <TopicIcon topic={topic} size={15} />
            {topic}
          </span>
        ))}
      </p>
      <div ref={body}>
        <Markdown text={page.markdown} images={page.images} />
      </div>
      <Problems problems={page.problems} />
      <Backlinks pages={page.backlinks} />
    </>
  );
}
