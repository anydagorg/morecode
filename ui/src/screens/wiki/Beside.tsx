import type { Schemas } from "../../api/client";
import { pageName, topicName, topicOf } from "./topics";
import { WikiLink } from "./WikiLink";

/** The pages before and after `page` in its topic; nothing when it is alone there. */
export function Beside({ page }: { page: Schemas["WikiPage"] }) {
  const { previous, next } = page;
  if (!previous && !next) return null;
  return (
    <nav className="mc-wiki-beside" aria-label={`More in ${topicName(topicOf(page))}`}>
      {previous && (
        <WikiLink slug={previous.slug} rel="prev" className="mc-button">
          <span aria-hidden="true">←</span>
          {pageName(previous)}
        </WikiLink>
      )}
      {next && (
        <WikiLink slug={next.slug} rel="next" className="mc-button">
          {pageName(next)}
          <span aria-hidden="true">→</span>
        </WikiLink>
      )}
    </nav>
  );
}
