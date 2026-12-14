import { AlarmClock, Check, ChevronDown, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSolveTimer } from "../../shell/SolveTimer";
import { listenKeys } from "../../shell/shortcuts";
import { formatTime, MAX_MINUTES, MIN_MINUTES, shownSeconds } from "../../solveTimer";

/**
 * The countdown's length as it is typed: the field may be empty or start with a 1 on the way to
 * another number, and shows the timer's own minutes again once it is left.
 */
function Minutes({ minutes }: { minutes: number }) {
  const timer = useSolveTimer();
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="mc-timer-minutes">
      <input
        type="number"
        min={MIN_MINUTES}
        max={MAX_MINUTES}
        value={typed ?? minutes}
        aria-label="Countdown minutes"
        onChange={(event) => {
          setTyped(event.target.value);
          const wanted = Number(event.target.value);
          if (wanted >= MIN_MINUTES) timer.setMinutes(wanted);
        }}
        onBlur={() => setTyped(null)}
      />
      <span>min</span>
    </label>
  );
}

/** The two-way switch, the presets and the start button of the timer's popup. */
function Options({ onClose }: { onClose: () => void }) {
  const timer = useSolveTimer();
  const state = useSyncExternalStore(timer.subscribe, timer.snapshot);
  return (
    <div className="mc-timer-popup" role="dialog" aria-label="Timer options">
      <div className="mc-timer-modes">
        <button
          type="button"
          aria-pressed={state.mode === "stopwatch"}
          onClick={() => timer.setMode("stopwatch")}
        >
          Stopwatch
        </button>
        <button
          type="button"
          aria-pressed={state.mode === "countdown"}
          onClick={() => timer.setMode("countdown")}
        >
          Countdown
        </button>
      </div>
      {state.mode === "countdown" ? (
        <>
          <div className="mc-timer-presets">
            {[15, 25, 45].map((minutes) => (
              <button
                key={minutes}
                type="button"
                aria-label={`${minutes} minutes`}
                aria-pressed={state.minutes === minutes}
                onClick={() => timer.setMinutes(minutes)}
              >
                {minutes}
              </button>
            ))}
          </div>
          <Minutes minutes={state.minutes} />
          <p>When it reaches zero it tells you and stops. Your code stays as it is.</p>
        </>
      ) : (
        <p>Counts up until you pause it, or until a submission is Accepted.</p>
      )}
      <button
        type="button"
        className="mc-button mc-timer-start"
        onClick={() => {
          // The button says what it starts from, so it always starts a fresh run.
          timer.reset();
          timer.start();
          onClose();
        }}
      >
        Start from {state.mode === "countdown" ? formatTime(state.minutes * 60) : "00:00"}
      </button>
    </div>
  );
}

/**
 * The solve timer in the problem's header: play or pause, the time, reset once there is a time,
 * and the options popup. The state machine is in `solveTimer.ts`.
 */
export function Timer() {
  const timer = useSolveTimer();
  const state = useSyncExternalStore(timer.subscribe, timer.snapshot);
  const [open, setOpen] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const options = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!group.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      options.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    const stopKeys = listenKeys(onKey, { target: document });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      stopKeys();
    };
  }, [open]);

  const running = state.phase === "running";
  const accepted = state.phase === "accepted";
  const label = accepted ? "Start again" : running ? "Pause the timer" : "Start the timer";

  return (
    <div className={`mc-timer mc-timer-${state.phase}`} ref={group}>
      <button
        type="button"
        className="mc-timer-button mc-timer-play"
        aria-label={label}
        title={label}
        onClick={() => (running ? timer.pause() : timer.start())}
      >
        {accepted ? (
          <Check aria-hidden="true" />
        ) : running ? (
          <Pause aria-hidden="true" />
        ) : (
          <Play aria-hidden="true" />
        )}
      </button>
      <span className="mc-timer-time" role="timer" aria-label="Solve timer">
        {formatTime(shownSeconds(state))}
      </span>
      {state.elapsedMs > 0 && (
        <button
          type="button"
          className="mc-timer-button"
          aria-label="Reset the timer"
          title="Reset the timer"
          onClick={() => timer.reset()}
        >
          <RotateCcw aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className="mc-timer-button"
        aria-label="Timer options"
        title="Timer options"
        aria-haspopup="dialog"
        aria-expanded={open}
        ref={options}
        onClick={() => setOpen((shown) => !shown)}
      >
        <ChevronDown aria-hidden="true" />
      </button>
      {open && <Options onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Under the header when a countdown reaches zero: it stopped, and the code is never locked. */
export function TimerNotice() {
  const timer = useSolveTimer();
  const state = useSyncExternalStore(timer.subscribe, timer.snapshot);
  if (state.phase !== "zero" || state.mode !== "countdown") return null;
  const minutes = `${state.minutes} ${state.minutes === 1 ? "minute" : "minutes"}`;
  return (
    <div className="mc-timer-notice" role="status">
      <AlarmClock aria-hidden="true" />
      <span>Time's up: {minutes}.</span>
      <button type="button" className="mc-button" onClick={() => timer.extend()}>
        5 more minutes
      </button>
      <button type="button" className="mc-button" onClick={() => timer.keepCounting()}>
        Keep counting
      </button>
      <button type="button" className="mc-button" onClick={() => timer.reset()}>
        Reset
      </button>
    </div>
  );
}
