import { Link, useLocation } from "react-router";
import { ALGORITHMS, learnPath, SYSTEM_DESIGN } from "../../addresses";
import { useWikiPage, WikiArticle } from "../wiki/WikiArticle";
import { WikiTimerBar } from "../wiki/WikiTimer";
import "../problems/problems.css";
import "../wiki/wiki.css";
import "../workspace/workspace.css";
import "./learn.css";

/**
 * A wiki page that no lesson shows (a pack's page about a topic the path does not have, or about
 * none): the page as a whole, in a lesson's frame, under Learn.
 */
export function LoosePage({ slug }: { slug: string }) {
  const { hash, key } = useLocation();
  const load = useWikiPage(slug);
  const subject = load.status === "ready" ? load.data.subject : ALGORITHMS;
  return (
    <div className="mc-page mc-lesson">
      <article className="mc-page-inner mc-lesson-inner mc-lesson-loose">
        <WikiTimerBar />
        <nav className="mc-lesson-crumbs" aria-label="Breadcrumb">
          {/* Under the Learn of the page's own subject (S4). */}
          <Link to={learnPath(subject)}>
            {subject === SYSTEM_DESIGN ? "System design" : "Learn"}
          </Link>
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
