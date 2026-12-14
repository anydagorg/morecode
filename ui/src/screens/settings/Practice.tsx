import { Target } from "lucide-react";
import { useRef, useState } from "react";
import { useApi } from "../../api/context";
import { saveBlind } from "../../blind";

/** Whether topics are hidden: changes at once, and back if the server did not save it. */
export function Practice({ blind }: { blind: boolean }) {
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
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  };

  return (
    <section className="mc-settings-section" aria-labelledby="settings-practice">
      <h2 id="settings-practice" tabIndex={-1}>
        <Target className="lucide" aria-hidden="true" />
        Practice
      </h2>
      <label className="mc-settings-toggle">
        <span className="mc-settings-card-name" id="settings-blind">
          Hide topics until a problem is solved
        </span>
        <span className="mc-settings-card-note" id="settings-blind-note">
          On the question, in the lists and in related reading.
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-labelledby="settings-blind"
          aria-describedby="settings-blind-note"
          checked={on}
          aria-checked={on}
          onChange={(event) => void change(event.currentTarget.checked)}
        />
      </label>
      {error && (
        <p className="mc-settings-refusal" role="alert">
          The server did not save that: {error}
        </p>
      )}
    </section>
  );
}
