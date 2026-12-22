/*
 * The action at the end of a list's row (docs/architecture/ui.md, "Lists"): a small button that
 * opens what the row names. With an `icon` it is that icon alone in the two-line form, its word as
 * the tooltip; without one it keeps its word. Its accessible name says the word and the row's name.
 */
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router";
import "./list.css";

export function ListAction({
  to,
  word,
  name,
  icon: Icon,
  primary = false,
}: {
  to: string;
  word: string;
  /** The row's name: "Review" of "Two Sum" is "Review Two Sum". */
  name: string;
  icon?: LucideIcon;
  primary?: boolean;
}) {
  return (
    <Link
      className={`mc-button mc-list-action${primary ? " mc-button-primary" : ""}`}
      to={to}
      aria-label={`${word} ${name}`}
    >
      {Icon && (
        <span className="mc-list-action-icon" title={word}>
          <Icon aria-hidden="true" />
        </span>
      )}
      <span className="mc-list-action-word">{word}</span>
    </Link>
  );
}
