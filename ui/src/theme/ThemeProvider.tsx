import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  cacheChoice,
  cachedChoice,
  onSystemSchemeChange,
  resolveTheme,
  systemPrefersDark,
  type ThemeChoice,
} from "./themes";
import { applyTheme, type Theme } from "./vars";

export interface ThemeControl {
  /** What the user picked: `system` or a theme name. */
  readonly choice: ThemeChoice;
  /** The theme on screen. */
  readonly theme: Theme;
  /** The user picked a theme. Saving it to the settings is the caller's job. */
  readonly setChoice: (choice: ThemeChoice) => void;
  /** The settings arrived. Ignored once the user has picked, so a slow answer cannot undo that. */
  readonly adopt: (choice: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeControl | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setState] = useState(cachedChoice);
  const prefersDark = useSyncExternalStore(onSystemSchemeChange, systemPrefersDark);
  const theme = resolveTheme(choice, prefersDark);
  const picked = useRef(false);

  useLayoutEffect(() => applyTheme(theme), [theme]);

  const show = useCallback((next: ThemeChoice) => {
    cacheChoice(next);
    setState(next);
  }, []);
  const setChoice = useCallback(
    (next: ThemeChoice) => {
      picked.current = true;
      show(next);
    },
    [show],
  );
  const adopt = useCallback(
    (next: ThemeChoice) => {
      if (!picked.current) show(next);
    },
    [show],
  );

  const control = useMemo(
    () => ({ choice, theme, setChoice, adopt }),
    [choice, theme, setChoice, adopt],
  );
  return <ThemeContext value={control}>{children}</ThemeContext>;
}

export function useTheme(): ThemeControl {
  const control = useContext(ThemeContext);
  if (!control) throw new Error("useTheme needs a ThemeProvider above it");
  return control;
}
