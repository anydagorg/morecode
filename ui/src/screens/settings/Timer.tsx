import { useTimerOnTypingSwitch } from "./hooks";

/** One switch: whether the solve timer starts by itself on the first change to the code. */
export function Timer({ timerOnTyping }: { timerOnTyping: boolean }) {
  const { on, change, error } = useTimerOnTypingSwitch(timerOnTyping);
  return (
    <section className="mc-settings-sub" aria-labelledby="settings-timer">
      <h3 id="settings-timer" tabIndex={-1} className="mc-settings-subheading">
        Timer
      </h3>
      <label className="mc-settings-toggle">
        <span className="mc-settings-row-title" id="settings-timer-typing">
          Start the timer when I type
        </span>
        <span className="mc-settings-row-note" id="settings-timer-typing-note">
          The first change to the code starts it. The play button still starts it, and a timer you
          paused stays paused.
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-labelledby="settings-timer-typing"
          aria-describedby="settings-timer-typing-note"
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
