import { useBlindSwitch, useRememberPlaceSwitch } from "./hooks";

/** Two switches: whether topics are hidden until a problem is solved, and where the app opens. */
export function Practice({ blind, rememberPlace }: { blind: boolean; rememberPlace: boolean }) {
  const { on, change, error } = useBlindSwitch(blind);
  const place = useRememberPlaceSwitch(rememberPlace);
  return (
    <section className="mc-settings-sub" aria-labelledby="settings-practice">
      <h3 id="settings-practice" tabIndex={-1} className="mc-settings-subheading">
        Topics and where you start
      </h3>
      <label className="mc-settings-toggle">
        <span className="mc-settings-row-title" id="settings-blind">
          Hide topics until a problem is solved
        </span>
        <span className="mc-settings-row-note" id="settings-blind-note">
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
        <span className="mc-settings-row-title" id="settings-place">
          Open where you left off
        </span>
        <span className="mc-settings-row-note" id="settings-place-note">
          After a restart, Problems opens where you left it: its filters and scroll, and the problem
          you had open.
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
