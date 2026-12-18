/** A problem's main topic, as a pill. */
export function TopicPill({ name }: { name: string }) {
  return <span className="mc-today-pill mc-today-pill-topic">{name}</span>;
}
