import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const DAY_WITH_YEAR = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** The day a page was marked read, as the app writes dates: "16 December", with the year when it is not this one. */
export function formatReadOn(at: number, now = new Date()): string {
  const date = new Date(at);
  return (date.getFullYear() === now.getFullYear() ? DAY : DAY_WITH_YEAR).format(date);
}

/**
 * The button at the end of a page: Mark as read, and once it is marked "Read on 16 December"; a
 * second press takes the mark away. It shows what the server answered, and says if it is refused.
 * Mount it afresh for each page.
 */
export function ReadMark({ page }: { page: Pick<Schemas["WikiPage"], "slug" | "read_at"> }) {
  const api = useApi();
  const [readAt, setReadAt] = useState(page.read_at);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const read = readAt !== null && readAt !== undefined;

  async function toggle() {
    setBusy(true);
    setError(undefined);
    try {
      const options = { params: { path: { slug: page.slug } } };
      const answer = unwrap(
        read
          ? await api.client.DELETE("/api/wiki/{slug}/read", options)
          : await api.client.PUT("/api/wiki/{slug}/read", options),
      );
      setReadAt(answer.read_at);
    } catch (reason) {
      const why = reason instanceof Error ? reason.message : String(reason);
      setError(`Could not ${read ? "unmark" : "mark"} the page: ${why}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mc-wiki-read">
      <button
        type="button"
        className={`mc-button mc-wiki-read-button${read ? " mc-wiki-read-done" : ""}`}
        disabled={busy}
        title={read ? "Press to mark it unread" : undefined}
        onClick={() => void toggle()}
      >
        <CircleCheck aria-hidden="true" />
        {read ? `Read on ${formatReadOn(readAt)}` : "Mark as read"}
      </button>
      {error && (
        <span role="alert" className="mc-wiki-read-error">
          {error}
        </span>
      )}
    </div>
  );
}
