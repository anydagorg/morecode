import { Pencil, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DIFFICULTIES, type Difficulty } from "./filters";
import { ListNameForm } from "./ListNameForm";
import type { ProblemSet } from "./sets";
import "./lists.css";

type Mode = "view" | "renaming" | "deleting";

/**
 * The picked set's progress, over all its problems whatever the other filters say. One of your
 * lists can also be renamed and deleted here; a pack's set offers nothing to change. `order` says how
 * the list is sorted, when that is not the set's own order.
 */
export function SetHeader({
  set,
  order,
  onRename,
  onDelete,
  onRemove,
}: {
  set: ProblemSet;
  order?: string | undefined;
  onRename: (title: string) => Promise<void>;
  onDelete: () => Promise<void>;
  /** Takes out a problem that no pack has, which has no row to do it from. */
  onRemove: (slug: string) => void;
}) {
  const own = set.pack === null;
  const { counts } = set;
  const [mode, setMode] = useState<Mode>("view");
  const [error, setError] = useState<string>();
  const rename = useRef<HTMLButtonElement>(null);
  const remove = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const before = useRef<Mode>("view");

  // The focus follows: to the safe answer of a question, then back to what asked it.
  useEffect(() => {
    if (mode === "deleting") keep.current?.focus();
    if (mode === "view" && before.current === "renaming") rename.current?.focus();
    if (mode === "view" && before.current === "deleting") remove.current?.focus();
    before.current = mode;
  }, [mode]);

  const confirmDelete = () => {
    setError(undefined);
    onDelete().catch((failure: unknown) => {
      const why = failure instanceof Error ? failure.message : String(failure);
      setError(`Could not delete the problem set: ${why}`);
    });
  };

  return (
    <section className="mc-set" aria-label={set.title}>
      <div className="mc-set-line">
        <strong>
          {counts.solved} of {counts.total} solved
        </strong>
        <progress aria-label="Solved" value={counts.solved} max={Math.max(counts.total, 1)} />
        {(Object.keys(DIFFICULTIES) as Difficulty[]).map((difficulty) => (
          <span key={difficulty} className={`mc-difficulty-${difficulty}`}>
            {DIFFICULTIES[difficulty]} {counts[difficulty].solved} of {counts[difficulty].total}
          </span>
        ))}
        <span className="mc-set-gap" />
        {order && <span className="mc-list-order">{order}</span>}
        {own && mode === "view" && (
          <>
            <button
              ref={rename}
              type="button"
              className="mc-button mc-set-action"
              onClick={() => setMode("renaming")}
            >
              <Pencil aria-hidden="true" />
              Rename
            </button>
            <button
              ref={remove}
              type="button"
              className="mc-button mc-set-action"
              onClick={() => setMode("deleting")}
            >
              <Trash2 aria-hidden="true" />
              Delete
            </button>
          </>
        )}
        {mode === "renaming" && (
          <ListNameForm
            initial={set.title}
            action="Save"
            onSubmit={async (title) => {
              await onRename(title);
              setMode("view");
            }}
            onCancel={() => setMode("view")}
          />
        )}
        {mode === "deleting" && (
          <>
            <span>Delete the problem set “{set.title}”? Its problems keep their progress.</span>
            <button type="button" className="mc-button mc-set-danger" onClick={confirmDelete}>
              Delete set
            </button>
            <button ref={keep} type="button" className="mc-button" onClick={() => setMode("view")}>
              Cancel
            </button>
          </>
        )}
      </div>
      {set.description && <p className="mc-set-note">{set.description}</p>}
      {set.missing.length > 0 && (
        <ul className="mc-set-missing" aria-label="In no pack now">
          <li className="mc-set-note">In no pack now:</li>
          {set.missing.map(({ slug }) => (
            <li key={slug}>
              <code>{slug}</code>
              <button
                type="button"
                className="mc-icon-button"
                aria-label={`Remove ${slug} from the set`}
                onClick={() => onRemove(slug)}
              >
                <X aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="mc-list-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
