import { useBlindSwitch, useRememberPlaceSwitch } from "./hooks";

/** The Practice section: whether topics are hidden until a problem is solved, and where you left off. */
export function Practice({ blind, rememberPlace }: { blind: boolean; rememberPlace: boolean }) {
  const { on, change, error } = useBlindSwitch(blind);
  const place = useRememberPlaceSwitch(rememberPlace);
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
      <label className="mc-settings-toggle">
        <span className="mc-settings-card-name" id="settings-place">
          Open where you left off
        </span>
        <span className="mc-settings-card-note" id="settings-place-note">
          After a restart, Practice opens where you left it: the list or the roadmap, its set,
          filters and topic, and the problem you had open.
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-labelledby="settings-place"
          aria-describedby="settings-place-note"
          checked={place.on}
          aria-checked={place.on}
          onChange={(event) => void place.change(event.currentTarget.checked)}
        />
      </label>
      {(error ?? place.error) && (
        <p className="mc-settings-refusal" role="alert">
          The server did not save that: {error ?? place.error}
        </p>
      )}
    </section>
  );
}
