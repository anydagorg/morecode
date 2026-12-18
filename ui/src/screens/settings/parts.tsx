import type { ReactNode } from "react";

/** A section of the page: a heading in the label style over its rows. */
export function Section({
  id,
  title,
  children,
}: {
  /** The heading's id is `settings-<id>`, which a link to the section names. */
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mc-settings-section" aria-labelledby={`settings-${id}`}>
      <h2 id={`settings-${id}`} tabIndex={-1} className="mc-settings-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A row: what it is and what it does at the left, its control at the right. */
export function Row({
  title,
  note,
  id,
  children,
}: {
  title: ReactNode;
  note?: ReactNode;
  /** Names the row for its control: the title is `<id>` and the note `<id>-note`. */
  id?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mc-settings-row">
      <div className="mc-settings-row-text">
        <span className="mc-settings-row-title" id={id}>
          {title}
        </span>
        {note !== undefined && (
          <span className="mc-settings-row-note" id={id && `${id}-note`}>
            {note}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
