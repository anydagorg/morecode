import { ArrowLeft } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { TopicMark } from "./TopicMark";
import { topicName, topicOf } from "./topics";
import { useWikiPage, WikiArticle } from "./WikiArticle";

/**
 * The page's topic (a `Topic`'s `id`), once it is known; the way back to the list, which a narrow
 * window does not show beside the page; and Back, which the desktop app has no other button for: it
 * returns to the problem a link was followed from.
 */
function PageNav({ topic }: { topic: string | undefined }) {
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
      {topic !== undefined && (
        <>
          <TopicMark topic={topic} size={18} />
          <span>{topicName(topic)}</span>
        </>
      )}
      <Link className="mc-wiki-all" to="/wiki">
        All pages
      </Link>
    </p>
  );
}

/** One page of the Wiki screen: the page and the topic above it, and the way back to the rest. */
export function WikiPage({ slug }: { slug: string }) {
  const { hash, key } = useLocation();
  const load = useWikiPage(slug);
  return (
    <article className="mc-wiki-page">
      <PageNav topic={load.status === "ready" ? topicOf(load.data) : undefined} />
      <WikiArticle load={load} hash={hash} nonce={key} />
    </article>
  );
}
