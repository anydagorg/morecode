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
import { cachedPrimary, cachePrimary, type Primary } from "./primary";
import { cachedSizes, cacheSizes, type Sizes, withTextSize } from "./sizes";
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
  /** The theme on screen, its text at the size the user picked. */
  readonly theme: Theme;
  /** The user picked a theme. Saving it to the settings is the caller's job. */
  readonly setChoice: (choice: ThemeChoice) => void;
  /** The settings arrived. Ignored once the user has picked, so a slow answer cannot undo that. */
  readonly adopt: (choice: ThemeChoice) => void;
  /** The size of the code, and that of all other text. */
  readonly sizes: Sizes;
  /** As `setChoice` and `adopt`, for the sizes. */
  readonly setSizes: (sizes: Sizes) => void;
  readonly adoptSizes: (sizes: Sizes) => void;
  /** The primary colour in use: one of a theme's `color.primaries`. */
  readonly primary: Primary;
  /** As `setChoice` and `adopt`, for the primary colour. */
  readonly setPrimary: (primary: Primary) => void;
  readonly adoptPrimary: (primary: Primary) => void;
}

const ThemeContext = createContext<ThemeControl | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setState] = useState(cachedChoice);
  const prefersDark = useSyncExternalStore(onSystemSchemeChange, systemPrefersDark);
  const [sizes, setSizesState] = useState(cachedSizes);
  const theme = useMemo(
    () => withTextSize(resolveTheme(choice, prefersDark), sizes.app),
    [choice, prefersDark, sizes.app],
  );
  const [primary, setPrimaryState] = useState(cachedPrimary);
  const picked = useRef(false);
  const sized = useRef(false);
  const coloured = useRef(false);

  useLayoutEffect(() => applyTheme(theme, document.documentElement, primary), [theme, primary]);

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

  const showSizes = useCallback((next: Sizes) => {
    cacheSizes(next);
    setSizesState(next);
  }, []);
  const setSizes = useCallback(
    (next: Sizes) => {
      sized.current = true;
      showSizes(next);
    },
    [showSizes],
  );
  const adoptSizes = useCallback(
    (next: Sizes) => {
      if (!sized.current) showSizes(next);
    },
    [showSizes],
  );

  const showPrimary = useCallback((next: Primary) => {
    cachePrimary(next);
    setPrimaryState(next);
  }, []);
  const setPrimary = useCallback(
    (next: Primary) => {
      coloured.current = true;
      showPrimary(next);
    },
    [showPrimary],
  );
  const adoptPrimary = useCallback(
    (next: Primary) => {
      if (!coloured.current) showPrimary(next);
    },
    [showPrimary],
  );

  const control = useMemo(
    () => ({
      choice,
      theme,
      setChoice,
      adopt,
      sizes,
      setSizes,
      adoptSizes,
      primary,
      setPrimary,
      adoptPrimary,
    }),
    [
      choice,
      theme,
      setChoice,
      adopt,
      sizes,
      setSizes,
      adoptSizes,
      primary,
      setPrimary,
      adoptPrimary,
    ],
  );
  return <ThemeContext value={control}>{children}</ThemeContext>;
}

export function useTheme(): ThemeControl {
  const control = useContext(ThemeContext);
  if (!control) throw new Error("useTheme needs a ThemeProvider above it");
  return control;
}

/** How much larger than the theme's the text is: 1 without a provider, so a drawing needs none. */
export const useTextScale = (): number => useContext(ThemeContext)?.theme.textScale ?? 1;
