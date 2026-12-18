import { DIFFICULTIES, type Difficulty } from "./filters";
import type { ProblemSet } from "./sets";
import "./lists.css";

/**
 * The picked set's progress, over all its problems whatever the other filters say. `order` says how
 * the list is sorted, when that is not the set's own order.
 */
export function SetHeader({ set, order }: { set: ProblemSet; order?: string | undefined }) {
  const { counts } = set;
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
      </div>
      {set.description && <p className="mc-set-note">{set.description}</p>}
    </section>
  );
}
