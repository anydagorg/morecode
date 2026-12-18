/*
 * The Lesson tab of a problem's left pane: the topic's lesson. Until the lesson has its screen
 * (#399) it is the wiki page that explains the problem's topic, read here as the panel beside the
 * problem reads it. Nothing else in the workspace depends on what this tab holds.
 */
import { useRef } from "react";
import type { Schemas } from "../../api/client";
import { useWikiPage, WikiArticle } from "../wiki/WikiArticle";

type Problem = Schemas["ProblemDetail"];

function Page({ slug }: { slug: string }) {
  const load = useWikiPage(slug);
  const root = useRef<HTMLDivElement>(null);
  return (
    <div ref={root}>
      <WikiArticle load={load} hash="" nonce={0} scrollRoot={root} />
    </div>
  );
}

export function LessonTab({
  problem,
  active,
  topicsHidden,
}: {
  problem: Problem;
  active: boolean;
  topicsHidden: boolean;
}) {
  const [page] = problem.wiki;
  // Its pages are about its topics, which may be hidden; and nothing is read before the tab is.
  if (topicsHidden) return <p className="mc-ws-empty">The topic is hidden until you solve it.</p>;
  if (!page) return <p className="mc-ws-empty">This problem has no lesson.</p>;
  return active ? <Page key={page.slug} slug={page.slug} /> : null;
}
