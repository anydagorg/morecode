import type { Schemas } from "../../api/client";
import { DIFFICULTIES } from "../problems/filters";

/** A problem's main topic, as a pill. */
export function TopicPill({ name }: { name: string }) {
  return <span className="mc-today-pill mc-today-pill-topic">{name}</span>;
}

/** A problem's difficulty, as a pill. */
export function DifficultyPill({ difficulty }: { difficulty: Schemas["Difficulty"] }) {
  return (
    <span className={`mc-today-pill mc-today-pill-${difficulty}`}>{DIFFICULTIES[difficulty]}</span>
  );
}
