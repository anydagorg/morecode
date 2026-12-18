import { Link, useLocation } from "react-router";
import { LEARN } from "../../addresses";
import { useWikiPage, WikiArticle } from "../wiki/WikiArticle";
import { WikiTimerBar } from "../wiki/WikiTimer";
import "../problems/problems.css";
import "../wiki/wiki.css";
import "../workspace/workspace.css";
import "./learn.css";

/**
 * A wiki page that no lesson shows (a pack's page about a topic the path does not have, or about
 * none): the page as a whole, in a lesson's frame, under the learning path.
 */
export function LoosePage({ slug }: { slug: string }) {
  const { hash, key } = useLocation();
  const load = useWikiPage(slug);
  return (
    <div className="mc-page mc-lesson">
      <article className="mc-page-inner mc-lesson-inner mc-lesson-loose">
        <WikiTimerBar />
        <nav className="mc-lesson-crumbs" aria-label="Breadcrumb">
          <Link to={LEARN}>Learning path</Link>
          {load.status === "ready" && (
            <>
              <span aria-hidden="true"> / </span>
              <span aria-current="page">{load.data.title}</span>
            </>
          )}
        </nav>
        <WikiArticle load={load} hash={hash} nonce={key} />
      </article>
    </div>
  );
}
