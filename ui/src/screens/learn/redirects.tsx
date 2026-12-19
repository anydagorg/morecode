/*
 * The wiki's addresses, and the Roadmap's, now that the learning path holds both
 * (docs/architecture/ui.md, "Addresses"). Each `replace`s its own history entry, so Back never
 * bounces through it.
 *
 *   #/wiki                  → #/learn
 *   #/wiki/<slug>#section   → the lesson or part that shows the page, its section kept, in
 *                             whichever section has it: a lesson may link to another's (S15)
 *   #/roadmap/<id>?topic=…  → that topic's lesson; without a topic, or one the path lacks, #/learn
 */
import { useCallback } from "react";
import { Navigate, useLocation, useParams } from "react-router";
import { LEARN, lessonPath, SYSTEM_DESIGN } from "../../addresses";
import { Loading } from "../../shell/states";
import { useSubjects } from "../../shell/subjects";
import { WikiAddressProvider } from "../wiki/WikiLink";
import { LoosePage } from "./LoosePage";
import { lessonOf, usePath } from "./path";

/**
 * `#/wiki/<slug>`: the lesson or part that shows the page, Algorithms' first, then System design's
 * when a pack of it is installed (S15). A page in no lesson shows by itself.
 */
export function WikiRedirect() {
  const { slug } = useParams();
  const { hash } = useLocation();
  const result = usePath();
  const design = useSubjects().some((subject) => subject.id === SYSTEM_DESIGN);
  const topics = result.status === "ready" ? result.data.topics : null;
  const address = useCallback(
    (page: string) => (topics ? (lessonOf(topics, page)?.address ?? null) : null),
    [topics],
  );
  if (!slug) return <Navigate to={LEARN} replace />;
  if (result.status === "loading") return <Loading label="Opening the lesson…" />;
  const lesson = topics && lessonOf(topics, slug);
  if (lesson) return <Navigate to={{ pathname: lesson.address, hash }} replace />;
  if (design) return <DesignRedirect slug={slug} hash={hash} address={address} />;
  return <Loose slug={slug} address={address} />;
}

/** No lesson shows it, or the path could not be read: the page alone is better than nothing. */
function Loose({ slug, address }: { slug: string; address: (page: string) => string | null }) {
  return (
    <WikiAddressProvider address={address}>
      <LoosePage slug={slug} />
    </WikiAddressProvider>
  );
}

/** A page Algorithms' lessons do not show: System design's lesson or part that does, if one does. */
function DesignRedirect({
  slug,
  hash,
  address,
}: {
  slug: string;
  hash: string;
  address: (page: string) => string | null;
}) {
  const result = usePath(SYSTEM_DESIGN);
  if (result.status === "loading") return <Loading label="Opening the lesson…" />;
  const lesson = result.status === "ready" && lessonOf(result.data.topics, slug, SYSTEM_DESIGN);
  if (lesson) return <Navigate to={{ pathname: lesson.address, hash }} replace />;
  return <Loose slug={slug} address={address} />;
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
