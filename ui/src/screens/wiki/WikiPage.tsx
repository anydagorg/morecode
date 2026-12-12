import { ArrowLeft, FileQuestion } from "lucide-react";
import { useCallback, useLayoutEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ApiError, type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { EmptyState, ErrorState, Loading } from "../../shell/states";
import { useLoad } from "../../shell/useLoad";
import { TopicIcon } from "../../topics/TopicIcon";
import { DIFFICULTIES, STATUSES } from "../problems/filters";
import { problemPath, STATUS_ICONS } from "../problems/ProblemTable";
import { Markdown } from "../workspace/Markdown";
import { findSection, wikiPath } from "./links";

type Page = Schemas["WikiPage"];

/**
 * The way back to the list, which a narrow window does not show beside the page, and Back, which
 * the desktop app has no other button for: it returns to the problem a link was followed from.
 */
function PageNav() {
  const navigate = useNavigate();
  const first = useLocation().key === "default";
  return (
    <p className="mc-wiki-nav">
      {!first && (
        <button type="button" className="mc-button" onClick={() => void navigate(-1)}>
          <ArrowLeft aria-hidden="true" />
          Back
        </button>
      )}
      <Link className="mc-wiki-all" to="/wiki">
        All pages
      </Link>
    </p>
  );
}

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
            <Link to={wikiPath(page.slug)}>{page.title}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One page. Mount it afresh for each slug, so it starts at its top. */
export function WikiPage({ slug }: { slug: string }) {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) =>
      unwrap(await api.client.GET("/api/wiki/{slug}", { params: { path: { slug } }, signal })),
    [api, slug],
  );
  const result = useLoad(load);
  const body = useRef<HTMLDivElement>(null);
  const { hash, key } = useLocation();
  const ready = result.status === "ready";

  // `key` changes with each navigation, so following the same link again scrolls there again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useLayoutEffect(() => {
    const heading = ready && body.current && findSection(body.current, hash);
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    // jsdom has no scrollIntoView.
    heading.scrollIntoView?.({ block: "start" });
  }, [ready, hash, key]);

  const content = () => {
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
          <Markdown text={page.markdown} images={page.images} visuals={page.visuals} />
        </div>
        <Problems problems={page.problems} />
        <Backlinks pages={page.backlinks} />
      </>
    );
  };

  return (
    <article className="mc-wiki-page">
      <PageNav />
      {content()}
    </article>
  );
}
