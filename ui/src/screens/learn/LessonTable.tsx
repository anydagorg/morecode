import type { KeyboardEvent } from "react";
import { Link } from "react-router";
import type { Row } from "./rows";

/** Up and Down move from row to row, as through the rows of the Problems screen. */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const links = Array.from(event.currentTarget.querySelectorAll("a"));
  const next = links[links.indexOf(event.target as HTMLAnchorElement) + step];
  event.preventDefault();
  next?.focus();
}

/**
 * The chosen subject's topics or lessons, in the order to read them: #, name, kind and, for a
 * subject with problems, how many of each topic's are solved. A row opens its topic's overview.
 */
export function LessonTable({ rows, label }: { rows: readonly Row[]; label: string }) {
  const measured = rows.some((row) => row.problems !== null);
  return (
    <div className="mc-learn-list">
      <table className="mc-learn-table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Lesson</th>
            <th scope="col">Kind</th>
            {measured && <th scope="col">Problems solved</th>}
          </tr>
        </thead>
        <tbody onKeyDown={moveFocus}>
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="mc-learn-number">{row.number}</td>
              <td className="mc-learn-name">
                <Link to={row.to}>{row.name}</Link>
              </td>
              <td className="mc-learn-kind">{row.kind}</td>
              {measured && (
                <td className="mc-learn-measure">
                  {row.problems && (
                    <span className="mc-learn-solved">
                      <span className="mc-learn-meter" aria-hidden="true">
                        <span
                          style={{
                            width: `${row.problems.total > 0 ? (100 * row.problems.solved) / row.problems.total : 0}%`,
                          }}
                        />
                      </span>
                      <span aria-hidden="true">
                        {row.problems.solved}/{row.problems.total}
                      </span>
                      <span className="mc-sr-only">
                        {row.problems.solved} of {row.problems.total}
                      </span>
                    </span>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
