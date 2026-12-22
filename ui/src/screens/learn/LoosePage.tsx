import { Link, useLocation } from "react-router";
import { ALGORITHMS, learnPath } from "../../addresses";
import { useSubjectName } from "../../shell/subjects";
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
  const name = useSubjectName(subject);
  return (
    <div className="mc-page mc-lesson">
      <article className="mc-page-inner mc-lesson-inner mc-lesson-loose">
        <WikiTimerBar />
        <nav className="mc-lesson-crumbs" aria-label="Breadcrumb">
          {/* Under the page's own subject (C9). */}
          <Link to={learnPath(subject)}>{name}</Link>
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
