import { type DiffLine, diffLines } from "./diff";

/** More lines than this are not drawn. */
const LINES = 2000;

const MARKS = { same: " ", removed: "−", added: "+" } as const;
const TAGS = { same: "span", removed: "del", added: "ins" } as const;

/** What `after` changes in `before`, read only. */
export function DiffView({
  before,
  after,
  label,
}: {
  before: readonly string[];
  after: readonly string[];
  label: string;
}) {
  const lines: DiffLine[] = diffLines(before, after);
  return (
    <figure className="mc-diff" aria-label={label}>
      <pre>
        {lines.slice(0, LINES).map((line, i) => {
          const Tag = TAGS[line.kind];
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: a line has no identity but its place.
            <Tag key={i} className={`mc-diff-${line.kind}`}>
              <span className="mc-diff-mark">{MARKS[line.kind]}</span>
              {line.text}
              {"\n"}
            </Tag>
          );
        })}
      </pre>
      {lines.length > LINES && <p>Only the first {LINES} lines are shown.</p>}
    </figure>
  );
}
