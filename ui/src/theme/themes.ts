import type { Theme } from "./vars";

/** Every folder in the repository's `themes/` is a theme; adding one needs no code. */
const files = import.meta.glob<Theme>("../../../themes/*/theme.json", {
  eager: true,
  import: "default",
});

export const themes: readonly Theme[] = Object.values(files).sort((a, b) =>
  a.name.localeCompare(b.name),
);

/** A theme name, or `system`: Paper or Paper dark, as the desktop is. */
export type ThemeChoice = string;
export const SYSTEM: ThemeChoice = "system";

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): Theme {
  const byName = (name: string) => themes.find((theme) => theme.name === name);
  const theme = byName(choice) ?? byName(prefersDark ? "paper-dark" : "paper");
  if (!theme) throw new Error("themes/paper and themes/paper-dark are missing from the build");
  return theme;
}

/* The settings on the server own the choice. This copy only spares the first paint a flash. */
const KEY = "morecode.theme";

export function cachedChoice(): ThemeChoice {
  try {
    return localStorage.getItem(KEY) ?? SYSTEM;
  } catch {
    return SYSTEM;
  }
}

export function cacheChoice(choice: ThemeChoice): void {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // Storage blocked: the next start follows the system until the settings arrive.
  }
}

const DARK = "(prefers-color-scheme: dark)";

export function systemPrefersDark(): boolean {
  return window.matchMedia?.(DARK).matches ?? false;
}

export function onSystemSchemeChange(listener: () => void): () => void {
  const query = window.matchMedia?.(DARK);
  query?.addEventListener("change", listener);
  return () => query?.removeEventListener("change", listener);
}
