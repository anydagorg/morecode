import { ArrowLeft } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { WikiArticle } from "./WikiArticle";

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

/** One page of the Wiki screen: the page, and the way back to the rest of the wiki. */
export function WikiPage({ slug }: { slug: string }) {
  const { hash, key } = useLocation();
  return (
    <article className="mc-wiki-page">
      <PageNav />
      <WikiArticle slug={slug} hash={hash} nonce={key} />
    </article>
  );
}
