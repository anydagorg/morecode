import { Download, ExternalLink, LoaderCircle, RotateCw, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { type DesktopBridge, type RestartResult, type UpdateState, useDesktop } from "./desktop";
import "./UpdateButton.css";

/** The states with nothing to show. */
type Hidden = "unsupported" | "disabled" | "idle" | "checking";

/** How long the answer to a refused restart stays beside the button. */
export const NOTE_MS = 5000;

/** The percentage as shown: a whole number from 0 to 100, never 100 before the download is. */
export function shownPercent(percent: number): number {
  return Number.isNaN(percent) ? 0 : Math.floor(Math.min(100, Math.max(0, percent)));
}

function refusal(result: Extract<RestartResult, { ok: false }>): string {
  if (result.reason === "busy") return "A run is going: restart when it ends";
  if (result.reason === "cancelled") return "Update cancelled";
  return result.message;
}

/** The shell's state: what it says now, then each change. `null` until it has said anything. */
function useUpdateState(bridge: DesktopBridge): UpdateState | null {
  const [state, setState] = useState<UpdateState | null>(null);
  useEffect(() => {
    let stopped = false;
    let changed = false;
    const stop = bridge.updates.onState((next) => {
      changed = true;
      setState(next);
    });
    bridge.updates
      .state()
      .then((first) => {
        // A change that arrived meanwhile is newer than this answer.
        if (!stopped && !changed) setState(first);
      })
      .catch(() => {});
    return () => {
      stopped = true;
      stop();
    };
  }, [bridge]);
  return state;
}

function Ring({ percent }: { percent: number }) {
  return (
    <svg className="mc-update-ring" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="mc-update-ring-track" cx="12" cy="12" r="10.5" />
      <circle
        className="mc-update-ring-fill"
        cx="12"
        cy="12"
        r="10.5"
        pathLength="100"
        strokeDasharray="100"
        strokeDashoffset={100 - percent}
        transform="rotate(-90 12 12)"
      />
    </svg>
  );
}

function Update({ bridge }: { bridge: DesktopBridge }) {
  const state = useUpdateState(bridge);
  const [note, setNote] = useState<string | null>(null);
  const pending = useRef(false);
  const noteId = useId();

  useEffect(() => {
    if (note === null) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  /** One request at a time: a double click must not ask for two restarts. */
  async function once(request: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setNote(null);
    try {
      await request();
    } finally {
      pending.current = false;
    }
  }

  const restart = () =>
    once(async () => {
      const result = await bridge.updates.restart();
      if (!result.ok) setNote(refusal(result));
    }).catch(() => setNote("Could not restart to update"));

  // A refused retry leaves the error on screen, to be tried again.
  const retry = () => once(() => bridge.updates.retry()).catch(() => {});

  if (
    !state ||
    state.kind === "unsupported" ||
    state.kind === "disabled" ||
    state.kind === "idle" ||
    state.kind === "checking"
  ) {
    return null;
  }

  const failure =
    state.kind === "error"
      ? `MoreCode ${state.version} did not ${state.stage}: ${state.message}`
      : undefined;

  function button(shown: Exclude<UpdateState, { kind: Hidden }>) {
    switch (shown.kind) {
      case "available":
      case "downloading": {
        const percent = shown.kind === "downloading" ? shownPercent(shown.percent) : null;
        const label = `MoreCode ${shown.version} is downloading${percent === null ? "" : `: ${percent}%`}`;
        // The download starts by itself, so there is nothing to press. `aria-disabled` rather
        // than `disabled` keeps the button, and so its name, in reach of the keyboard.
        return (
          <button
            type="button"
            className="mc-button mc-update-button"
            aria-disabled="true"
            aria-label={label}
            title={label}
          >
            <span className="mc-update-icon">
              <Download aria-hidden="true" />
              {percent === null ? <span className="mc-update-dot" /> : <Ring percent={percent} />}
            </span>
          </button>
        );
      }
      case "ready":
        return (
          <button
            type="button"
            className="mc-button mc-update-button mc-update-ready"
            title={`Restart to update to MoreCode ${shown.version}`}
            onClick={restart}
          >
            <RotateCw aria-hidden="true" />
            <span className="mc-update-text">Restart to update</span>
          </button>
        );
      case "installing":
        return (
          <button
            type="button"
            className="mc-button mc-update-button"
            title={`Installing MoreCode ${shown.version}…`}
            disabled
          >
            <LoaderCircle className="mc-spin" aria-hidden="true" />
            <span className="mc-update-text">Installing…</span>
          </button>
        );
      case "error":
        return (
          <button
            type="button"
            className="mc-button mc-update-button"
            title={`${failure}. Retry`}
            aria-describedby={noteId}
            onClick={retry}
          >
            <TriangleAlert className="mc-update-narrow-icon" aria-hidden="true" />
            <span className="mc-update-text">Retry</span>
          </button>
        );
    }
  }

  return (
    <div className="mc-update" data-state={state.kind}>
      {/* Always here, so that what is put in it is read out. */}
      <span id={noteId} className="mc-update-note" role="status" title={failure}>
        {state.kind === "error" ? (
          <>
            <TriangleAlert aria-hidden="true" />
            <span>{state.message}</span>
          </>
        ) : (
          state.kind === "ready" && note
        )}
      </span>
      {state.kind === "error" && state.releasePage !== undefined && (
        <a
          className="mc-update-release"
          href={state.releasePage}
          target="_blank"
          rel="noreferrer"
          title="Release page"
        >
          {/* In a narrow window, as in the sidebar's rail, the link is this icon. */}
          <ExternalLink className="mc-update-narrow-icon" aria-hidden="true" />
          <span className="mc-update-text">Release page</span>
        </a>
      )}
      {button(state)}
    </div>
  );
}

/** The last item of the top bar: nothing without the desktop shell, or without an update. */
export function UpdateButton() {
  const bridge = useDesktop();
  return bridge && <Update bridge={bridge} />;
}
