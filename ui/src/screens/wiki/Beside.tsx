import { Link } from "react-router";
import type { Schemas } from "../../api/client";
import { wikiPath } from "./links";
import { pageName, topicName, topicOf } from "./topics";

/** The pages before and after `page` in its topic; nothing when it is alone there. */
export function Beside({ page }: { page: Schemas["WikiPage"] }) {
  const { previous, next } = page;
  if (!previous && !next) return null;
  return (
    <nav className="mc-wiki-beside" aria-label={`More in ${topicName(topicOf(page))}`}>
      {previous && (
        <Link className="mc-button" rel="prev" to={wikiPath(previous.slug)}>
          <span aria-hidden="true">←</span>
          {pageName(previous)}
        </Link>
      )}
      {next && (
        <Link className="mc-button" rel="next" to={wikiPath(next.slug)}>
          {pageName(next)}
          <span aria-hidden="true">→</span>
        </Link>
      )}
    </nav>
  );
}
