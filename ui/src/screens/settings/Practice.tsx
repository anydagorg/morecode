import { useRememberPlaceSwitch } from "./hooks";

/** One switch: whether the app opens where you left off (hidden topics are under Appearance). */
export function Practice({ rememberPlace }: { rememberPlace: boolean }) {
  const place = useRememberPlaceSwitch(rememberPlace);
  return (
    <section className="mc-settings-sub" aria-labelledby="settings-practice">
      <h3 id="settings-practice" tabIndex={-1} className="mc-settings-subheading">
        Where you start
      </h3>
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
      {place.error && (
        <p className="mc-settings-refusal" role="alert">
          The server did not save that: {place.error}
        </p>
      )}
    </section>
  );
}
