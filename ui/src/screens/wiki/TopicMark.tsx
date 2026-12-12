import { grown, TopicIcon } from "../../topics/TopicIcon";

/** A topic's drawing, by the topic's `id`; the pages about no topic, whose `id` is empty, get a book. */
export function TopicMark({ topic, size }: { topic: string; size: number }) {
  if (topic) return <TopicIcon topic={topic} size={size} />;
  return (
    <svg
      className="mc-topic-icon"
      width={size}
      height={size}
      style={grown(size)}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 21H20v-3" />
      <path className="mc-topic-icon-line" d="M8.5 8h7" />
    </svg>
  );
}
