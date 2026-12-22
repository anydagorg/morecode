/*
 * When the server's data is cleared (Reset all progress) or replaced (Import progress), what the UI
 * holds of its own has to go with it, or it writes the old data back or shows places that are
 * gone. `useDataChange` does the whole thing around the request: the drafts stop sending first
 * (a save on its way could land after the change), and once the server has changed, the drafts and
 * their copies in storage, the solve timer, the kept places and the problem as it was left are
 * dropped, the theme, the primary colour, the text sizes and the settings for where you left off, for the timer and for
 * the folded sections are read again, and the sidebar is asked again.
 * Every other screen reads its data when it opens. See docs/architecture/ui.md#changing-all-the-data.
 */
import { createContext, type ReactNode, useCallback, useContext, useMemo, useReducer } from "react";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { setFoldedSections } from "../foldedSections";
import { setOpenDecks } from "../openDecks";
import { setOpenTopics } from "../openTopics";
import { customCases } from "../screens/workspace/customCases";
import { discardDrafts, holdDrafts } from "../screens/workspace/drafts";
import { forgetPlace } from "../screens/workspace/place";
import { runSession } from "../screens/workspace/runs";
import { primaryOf } from "../theme/primary";
import { sizesOf } from "../theme/sizes";
import { useTheme } from "../theme/ThemeProvider";
import { setTimerOnTyping } from "../timerOnTyping";
import { dropPlaces, setRememberPlace } from "./keptPlaces";
import { useSolveTimer } from "./SolveTimer";

const Version = createContext<{ version: number; changed: () => void } | null>(null);

/** Counts the changes of the whole data, for what is drawn from it to start again. */
export function DataVersionProvider({ children }: { children: ReactNode }) {
  const [version, changed] = useReducer((times: number) => times + 1, 0);
  const value = useMemo(() => ({ version, changed }), [version]);
  return <Version value={value}>{children}</Version>;
}

/** How many times all the data has been changed since the page opened. */
export function useDataVersion(): number {
  return useContext(Version)?.version ?? 0;
}

/**
 * Runs `request`, which changes all the server's data, and brings the UI into line with the result.
 * It throws what `request` throws, and then nothing has changed here either: the drafts send
 * again what they held.
 */
export function useDataChange(): <T>(request: () => Promise<T>) => Promise<T> {
  const api = useApi();
  const timer = useSolveTimer();
  const { setChoice, setSizes, setPrimary } = useTheme();
  const changed = useContext(Version)?.changed;

  return useCallback(
    async <T,>(request: () => Promise<T>): Promise<T> => {
      const release = await holdDrafts(api);
      let answer: T;
      try {
        answer = await request();
      } catch (failure) {
        release();
        throw failure;
      }
      // The server has the new data from here on: nothing of the old may reach it.
      discardDrafts(api);
      timer.forget();
      dropPlaces(api);
      forgetPlace(api);
      runSession.clear(api);
      customCases.clear(api);
      try {
        const settings = unwrap(await api.client.GET("/api/settings"));
        setChoice(settings.theme);
        setPrimary(primaryOf(settings.primary));
        setSizes(sizesOf(settings));
        setRememberPlace(api, settings.remember_place);
        setTimerOnTyping(api, settings.timer_on_typing);
        setFoldedSections(api, settings.folded_sections);
        setOpenDecks(api, settings.open_decks);
        setOpenTopics(api, settings.open_topics);
      } catch {
        // The settings stay as they are on screen; the change was made all the same.
      }
      changed?.();
      return answer;
    },
    [api, timer, setChoice, setSizes, setPrimary, changed],
  );
}
