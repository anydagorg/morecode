import { useBlindSwitch } from "./hooks";

/** The Practice section: whether topics are hidden until a problem is solved. */
export function Practice({ blind }: { blind: boolean }) {
  const { on, change, error } = useBlindSwitch(blind);
  return (
    <section className="mc-settings-section" aria-labelledby="settings-practice">
      <h2 id="settings-practice" tabIndex={-1}>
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
