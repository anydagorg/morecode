import { Check } from "lucide-react";
import { useState } from "react";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { pathChanged } from "../../shell/learningPath";
import { formatReadOn } from "../wiki/ReadMark";
import type { Topic } from "./path";

/** When the lesson was read: the day its last part was marked. */
const readOn = (parts: Topic["lesson"]["parts"]) =>
  Math.max(...parts.map((part) => part.read_at ?? 0));

/**
 * **Read**, at the end of a lesson: marks every part of it read (`PUT /api/wiki/{slug}/read` for
 * each), so that the lesson is read (M10), and shows a tick once it is; pressed again, it takes
 * every mark away. Read marks stay the wiki pages' own. It shows what the server answered: after
 * the requests the sidebar is told, and `onChange` reads the path again; the button stays busy
 * until that read has settled, so it is never pressed on a state that is gone. A refusal is said
 * beside it and stays when the lesson's state changes with it (a part unmarked, another not).
 */
export function LessonRead({
  topic,
  onChange,
}: {
  topic: Topic;
  onChange: () => Promise<void> | void;
}) {
  const api = useApi();
  const { parts, read } = topic.lesson;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (parts.length === 0) return null;

  async function toggle() {
    setBusy(true);
    setError(undefined);
    // Only what is not as it should be: a part read on its own keeps the day it was read.
    const changing = parts.filter((part) => part.read === read);
    const results = await Promise.allSettled(
      changing.map(async ({ slug }) => {
        const options = { params: { path: { slug } } };
        unwrap(
          read
            ? await api.client.DELETE("/api/wiki/{slug}/read", options)
            : await api.client.PUT("/api/wiki/{slug}/read", options),
        );
      }),
    );
    const failed = results.find((result) => result.status === "rejected");
    if (failed) {
      const why = failed.reason instanceof Error ? failed.reason.message : String(failed.reason);
      setError(`Could not ${read ? "unmark" : "mark"} the lesson: ${why}`);
    }
    pathChanged();
    await onChange();
    setBusy(false);
  }

  const title = read
    ? `Read on ${formatReadOn(readOn(parts))}. Press to mark it unread.`
    : parts.length > 1
      ? `Marks its ${parts.length} parts read`
      : "Marks the lesson read";
  return (
    <span className="mc-lesson-read">
      {error && (
        <span role="alert" className="mc-lesson-read-error">
          {error}
        </span>
      )}
      <button
        type="button"
        className="mc-button mc-lesson-read-button"
        aria-pressed={read}
        disabled={busy}
        title={title}
        onClick={() => void toggle()}
      >
        {read && <Check aria-hidden="true" />}
        Read
      </button>
    </span>
  );
}
