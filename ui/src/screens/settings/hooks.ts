/*
 * What the Settings page and the quick panel (shell/QuickSettings.tsx) both change, the same way:
 * at once, saved, and back with the reason if the server does not keep it.
 */
import { useRef, useState } from "react";
import { type Api, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { saveBlind } from "../../blind";
import { saveRememberPlace } from "../../shell/keptPlaces";
import type { Primary } from "../../theme/primary";
import { useTheme } from "../../theme/ThemeProvider";
import type { ThemeChoice } from "../../theme/themes";
import { saveTimerOnTyping } from "../../timerOnTyping";

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The theme picked, a pick that applies at once, and why the last one was not saved. */
export function useThemePick() {
  const api = useApi();
  const theme = useTheme();
  const [error, setError] = useState<string | null>(null);

  const pick = async (name: ThemeChoice) => {
    const previous = theme.choice;
    theme.setChoice(name);
    setError(null);
    try {
      unwrap(await api.client.PATCH("/api/settings", { body: { theme: name } }));
    } catch (failure) {
      theme.setChoice(previous);
      setError(reason(failure));
    }
  };

  return { choice: theme.choice, pick, error };
}

/** The primary colour picked, a pick that applies at once, and why the last one was not saved. */
export function usePrimaryPick() {
  const api = useApi();
  const theme = useTheme();
  const [error, setError] = useState<string | null>(null);
  /** Counts the picks: only the last one's refusal puts the colour back. */
  const latest = useRef(0);
  /** What the server last said it has. */
  const saved = useRef(theme.primary);

  const pick = async (name: Primary) => {
    latest.current += 1;
    const mine = latest.current;
    theme.setPrimary(name);
    setError(null);
    try {
      unwrap(await api.client.PATCH("/api/settings", { body: { primary: name } }));
      saved.current = name;
    } catch (failure) {
      if (mine !== latest.current) return;
      theme.setPrimary(saved.current);
      setError(reason(failure));
    }
  };

  return { primary: theme.primary, pick, error };
}

/** A setting that is a switch: changes at once, and back if the server did not save it. */
function useSwitch(initial: boolean, save: (api: Api, on: boolean) => Promise<void>) {
  const api = useApi();
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  /** What the server last said it has. */
  const saved = useRef(initial);
  /** Counts the changes: only the last one's refusal moves the switch back. */
  const latest = useRef(0);

  const change = async (next: boolean) => {
    latest.current += 1;
    const mine = latest.current;
    setOn(next);
    setError(null);
    try {
      await save(api, next);
      saved.current = next;
    } catch (failure) {
      if (mine !== latest.current) return;
      setOn(saved.current);
      setError(reason(failure));
    }
  };

  return { on, change, error };
}

/** Whether topics are hidden. */
export const useBlindSwitch = (blind: boolean) => useSwitch(blind, saveBlind);

/** Whether the app opens where you left off. */
export const useRememberPlaceSwitch = (remember: boolean) => useSwitch(remember, saveRememberPlace);

/** Whether the solve timer starts on the first change to the code. */
export const useTimerOnTypingSwitch = (on: boolean) => useSwitch(on, saveTimerOnTyping);
