import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { ALGORITHMS, learnPath } from "../../addresses";
import { useApi } from "../../api/context";
import { rememberPageSubject } from "../../shell/places";
import { useSubjectName } from "../../shell/subjects";
import { useWikiPage, WikiArticle } from "../wiki/WikiArticle";
import { WikiTimerBar } from "../wiki/WikiTimer";
import "../problems/problems.css";
import "../wiki/wiki.css";
import "../workspace/workspace.css";
import "./learn.css";

/**
 * A wiki page that no lesson shows (a pack's page about a topic the path does not have, or about
 * none): the page as a whole, in a lesson's frame, under its subject.
 */
export function LoosePage({ slug }: { slug: string }) {
  const { hash, key, pathname } = useLocation();
  const api = useApi();
  const load = useWikiPage(slug);
  const read = load.status === "ready" ? load.data.subject : null;
  const subject = read ?? ALGORITHMS;
  const name = useSubjectName(subject);
  // The sidebar lights the page's own subject, which its address does not say.
  useEffect(() => {
    if (read) rememberPageSubject(api, pathname, read);
  }, [api, pathname, read]);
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
