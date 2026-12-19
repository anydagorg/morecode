/*
 * The primary colour: which of a theme's `color.primaries` is the one `--mc-color-action-*` takes.
 * The server allows the same five names (`routes/settings.rs`) and refuses any other.
 */

export const PRIMARIES = ["green", "blue", "purple", "rose", "graphite"] as const;
export type Primary = (typeof PRIMARIES)[number];
export const DEFAULT_PRIMARY: Primary = "green";

export const isPrimary = (value: unknown): value is Primary =>
  typeof value === "string" && (PRIMARIES as readonly string[]).includes(value);

/** `value` if it is one of the five, else the default. */
export const primaryOf = (value: unknown): Primary => (isPrimary(value) ? value : DEFAULT_PRIMARY);

/** `blue` → `Blue`. */
export const primaryLabel = (name: Primary): string => name.charAt(0).toUpperCase() + name.slice(1);

/* The settings on the server own the choice. This copy only spares the first paint a flash. */
const KEY = "morecode.primary";

export function cachedPrimary(): Primary {
  try {
    return primaryOf(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_PRIMARY;
  }
}

export function cachePrimary(primary: Primary): void {
  try {
    localStorage.setItem(KEY, primary);
  } catch {
    // Storage blocked: the next start is green until the settings arrive.
  }
}
