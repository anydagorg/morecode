import type { ReactNode } from "react";

/**
 * A filter that names itself (C8): its empty choice reads its name, and a chosen value takes the
 * name's place. A screen reader gets the name either way.
 */
export function FilterSelect({
  name,
  value,
  onChange,
  children,
}: {
  name: "Set" | "Topic" | "Difficulty" | "Status";
  /** `""` when nothing is chosen. */
  value: string;
  onChange: (value: string) => void;
  /** The choices after the empty one. */
  children: ReactNode;
}) {
  return (
    <select
      className={`mc-filter mc-filter-${name.toLowerCase()}`}
      aria-label={name}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{name}</option>
      {children}
    </select>
  );
}
