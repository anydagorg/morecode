import { Play } from "lucide-react";
import { Link } from "react-router";
import { type QueueRow, rowAddress } from "./queue";
import "./startReview.css";

/**
 * The primary button of Review and of Today (C12): "Start review · 6", which opens the first row of
 * the queue. One component, so the two screens have the same words and count. None with nothing due.
 */
export function StartReview({ queue }: { queue: readonly QueueRow[] }) {
  const first = queue[0];
  return first ? (
    <Link className="mc-button mc-button-primary mc-start-review" to={rowAddress(first)}>
      <Play className="lucide" aria-hidden="true" />
      Start review · {queue.length}
    </Link>
  ) : null;
}
