/*
 * What the settings dialog and the quick panel (shell/QuickSettings.tsx) both change, the same way:
 * at once, saved, and back with the reason if the server does not keep it.
 */
import { useRef, useState } from "react";
import { unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { saveBlind } from "../../blind";
import { useTheme } from "../../theme/ThemeProvider";
import type { ThemeChoice } from "../../theme/themes";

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

/** Whether topics are hidden: changes at once, and back if the server did not save it. */
export function useBlindSwitch(blind: boolean) {
  const api = useApi();
  const [on, setOn] = useState(blind);
  const [error, setError] = useState<string | null>(null);
  /** What the server last said it has. */
  const saved = useRef(blind);
  /** Counts the changes: only the last one's refusal moves the switch back. */
  const latest = useRef(0);

  const change = async (next: boolean) => {
    latest.current += 1;
    const mine = latest.current;
    setOn(next);
    setError(null);
    try {
      await saveBlind(api, next);
      saved.current = next;
    } catch (failure) {
      if (mine !== latest.current) return;
      setOn(saved.current);
      setError(reason(failure));
    }
  };

  return { on, change, error };
}
