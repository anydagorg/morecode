/*
 * The wiki's addresses, and the Roadmap's, now that the learning path holds both
 * (docs/architecture/ui.md, "Addresses"). Each `replace`s its own history entry, so Back never
 * bounces through it.
 *
 *   #/wiki                  → #/learn
 *   #/wiki/<slug>#section   → the lesson or part that shows the page, its section kept, in
 *                             the page's own subject: a lesson may link to another's (S15)
 *   #/roadmap/<id>?topic=…  → that topic's lesson; without a topic, or one the path lacks, #/learn
 */
import { useCallback } from "react";
import { Navigate, useLocation, useParams } from "react-router";
import { LEARN, lessonPath, type SubjectId } from "../../addresses";
import { Loading } from "../../shell/states";
import { useWikiPage } from "../wiki/WikiArticle";
import { WikiAddressProvider } from "../wiki/WikiLink";
import { LoosePage } from "./LoosePage";
import { lessonOf, usePath } from "./path";

/**
 * `#/wiki/<slug>`: the lesson or part that shows the page, on the path of the page's own subject. A
 * page in no lesson shows by itself, as does one that cannot be read, which then says why.
 */
export function WikiRedirect() {
  const { slug } = useParams();
  const { hash } = useLocation();
  if (!slug) return <Navigate to={LEARN} replace />;
  return <PageRedirect key={slug} slug={slug} hash={hash} />;
}

function PageRedirect({ slug, hash }: { slug: string; hash: string }) {
  const page = useWikiPage(slug);
  if (page.status === "loading") return <Loading label="Opening the lesson…" />;
  if (page.status === "error") return <LoosePage slug={slug} />;
  return <LessonRedirect slug={slug} hash={hash} subject={page.data.subject} />;
}

function LessonRedirect({
  slug,
  hash,
  subject,
}: {
  slug: string;
  hash: string;
  subject: SubjectId;
}) {
  const result = usePath(subject);
  const topics = result.status === "ready" ? result.data.topics : null;
  const address = useCallback(
    (page: string) => (topics ? (lessonOf(topics, page, subject)?.address ?? null) : null),
    [topics, subject],
  );
  if (result.status === "loading") return <Loading label="Opening the lesson…" />;
  const lesson = topics && lessonOf(topics, slug, subject);
  if (lesson) return <Navigate to={{ pathname: lesson.address, hash }} replace />;
  // No lesson shows it, or the path could not be read: the page alone is better than nothing.
  return (
    <WikiAddressProvider address={address}>
      <LoosePage slug={slug} />
    </WikiAddressProvider>
  );
}

/** `#/roadmap/<id>?topic=<name>`: the topic's lesson, as its panel was. */
export function RoadmapRedirect() {
  const { search } = useLocation();
  const name = new URLSearchParams(search).get("topic");
  const result = usePath();
  if (!name) return <Navigate to={LEARN} replace />;
  if (result.status === "loading") return <Loading label="Opening the lesson…" />;
  const topic = result.status === "ready" && result.data.topics.find((one) => one.name === name);
  return <Navigate to={topic ? lessonPath(topic.slug) : LEARN} replace />;
}
