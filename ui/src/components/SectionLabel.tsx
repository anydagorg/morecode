import type { SubjectId } from "../addresses";
import { useSectionName } from "../shell/subjects";
import "./sectionLabel.css";

/**
 * The section a place belongs to, in a small label over its title (S4): "System design" over
 * Learn. Nothing while the app has one subject, which has no sections to tell apart.
 */
export function SectionLabel({ subject }: { subject: SubjectId }) {
  const name = useSectionName(subject);
  return name === null ? null : <p className="mc-section-label">{name}</p>;
}
