import { ChevronLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { Api } from "../../api/client";
import { useApi } from "../../api/context";
import { readReviews } from "../../reviews";
import { PROBLEMS } from "../practice/address";
import {
  readTopicProgress,
  type Streak,
  streakAfter,
  streakWords,
  type TopicProgress,
} from "./afterSubmit";
import type { ProblemBack, SetProgress } from "./setNavigation";
import "./afterSubmit.css";

/** What comes after this one today: how many are left and the next, in order. */
interface NextReview {
  readonly left: number;
  readonly next: { readonly slug: string; readonly title: string } | null;
}

async function nextToday(api: Api, slug: string): Promise<NextReview> {
  const { today } = await readReviews(api);
  const left = today.filter((one) => one.problem.slug !== slug);
  const first = left[0]?.problem;
  return { left: left.length, next: first ? { slug: first.slug, title: first.title } : null };
}

/**
 * Under the review row of an accepted Submit: how far the topic is and the streak, then Next and
 * the problem's one back, "Back to <where it was opened from>", as the bar has it. In a review, the next review of today takes the place of the topic's next problem.
 * `solve` is the accepted submission, which reads it all again.
 */
export function AfterSubmit({
  slug,
  solve,
  inReview,
  setProgress,
  back,
  onNavigate,
}: {
  slug: string;
  solve: number | null;
  /** It was a review. */
  inReview: boolean;
  /** Where the problem was opened from a set: said when no topic of the path holds it. */
  setProgress?: SetProgress | null | undefined;
  /** The way back; the list when it is not known. */
  back?: ProblemBack | null | undefined;
  onNavigate?: ((slug: string) => void) | undefined;
}) {
  const api = useApi();
  const [topic, setTopic] = useState<TopicProgress | null>();
  const [streak, setStreak] = useState<{ now: Streak; was: Streak | null } | null>();
  const [review, setReview] = useState<NextReview>();

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new solve reads it all again.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    readTopicProgress(api, slug, signal).then(
      (found) => !signal.aborted && setTopic(found),
      () => !signal.aborted && setTopic(null),
    );
    void streakAfter(api, slug, signal).then((found) => !signal.aborted && setStreak(found));
    if (inReview) {
      nextToday(api, slug).then(
        (found) => !signal.aborted && setReview(found),
        () => {},
      );
    }
    return () => controller.abort();
  }, [api, slug, inReview, solve]);

  // What the problem was opened from (a set, a topic's list, all problems) is what is worked
  // through; opened from anywhere else, it is the problem's own topic.
  const scope = setProgress
    ? {
        name: setProgress.title,
        solved: setProgress.solved,
        total: setProgress.total,
        next: setProgress.next,
      }
    : topic
      ? { name: topic.name, solved: topic.solved, total: topic.total, next: topic.next }
      : null;
  const next = inReview ? review?.next : scope?.next;
  return (
    <div className="mc-after">
      <p className="mc-after-facts">
        {scope && (
          <span>
            <b>{scope.name}</b>{" "}
            <span>
              {scope.solved} of {scope.total} solved
            </span>
          </span>
        )}
        {streak && streak.now.current > 0 && (
          <span>
            <b>Streak</b> <span>{streakWords(streak.now, streak.was)}</span>
          </span>
        )}
        {inReview && review && (
          <span>
            {review.left === 0 ? "No more reviews today." : `${review.left} more to review today`}
          </span>
        )}
      </p>
      <div className="mc-after-actions">
        {next && (
          <button
            type="button"
            className="mc-button mc-button-primary"
            onClick={() => onNavigate?.(next.slug)}
          >
            Next: {next.title}
          </button>
        )}
        <Link
          to={back?.to ?? { pathname: PROBLEMS, search: "" }}
          className="mc-button mc-after-back"
        >
          <ChevronLeft aria-hidden="true" />
          Back to {back?.name ?? "Problems"}
        </Link>
      </div>
    </div>
  );
}
