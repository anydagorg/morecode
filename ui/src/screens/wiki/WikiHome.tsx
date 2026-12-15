import { Link } from "react-router";
import { wikiPath } from "./links";
import { TopicMark } from "./TopicMark";
import { byTopic, type Page } from "./topics";

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

/** What the wiki shows before a page is picked: every topic in a line, with its pages. */
export function WikiHome({ pages }: { pages: readonly Page[] }) {
  const topics = byTopic(pages);
  const named = topics.filter((topic) => topic.id).length;
  const basics = named < topics.length;
  return (
    <div className="mc-wiki-page">
      <h1 className="mc-wiki-title">Wiki</h1>
      <p>
        {count(pages.length, "page")}
        {named > 0 &&
          ` in ${count(named, "topic")}${basics ? " and the basics" : ""}, in the order of the roadmap`}
        .
      </p>
      <div className="mc-wiki-topics">
        {topics.map(({ id, name, idea, overview, pages }) => (
          <section key={id} aria-label={name}>
            <TopicMark topic={id} size={28} />
            <h2>
              {overview ? (
                <Link className="mc-wiki-topic" to={wikiPath(overview.slug)}>
                  {name}
                </Link>
              ) : (
                name
              )}
            </h2>
            {idea && <p>{idea}</p>}
            <ul>
              {pages
                .filter((page) => page !== overview)
                .map((page) => (
                  <li key={page.slug}>
                    <Link to={wikiPath(page.slug)}>{page.title}</Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
