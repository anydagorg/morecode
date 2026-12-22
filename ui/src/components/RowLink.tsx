/*
 * A row that opens something is its own link (C3; docs/architecture/ui.md, "A row that is a link"):
 * the row has the class `mc-link-row`, its name is a `RowLink`, whose hit area is the whole row, and
 * it ends with a `RowChevron`. A row has no button for what it opens; a fold or a star beside the
 * link is a `<button>` of its own, which lies over it.
 */
import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import "./rowLink.css";

export function RowLink({
  to,
  does,
  describedBy,
  children: name,
}: {
  to: string;
  /** What the row says and what opening it does: "quiz, best 5 of 5, take again". */
  does: string;
  /** The id of what else to say of the row, after its name: its step's tooltip (StepTip.tsx). */
  describedBy?: string | undefined;
  /** The row's name, which its accessible name starts with. */
  children: string;
}) {
  return (
    <Link
      className="mc-row-link"
      to={to}
      aria-label={`${name}, ${does}`}
      aria-describedby={describedBy}
    >
      {name}
    </Link>
  );
}

/** The mark of a row that opens something. The link says it in words. */
export function RowChevron() {
  return <ChevronRight className="lucide mc-row-chevron" aria-hidden="true" />;
}
