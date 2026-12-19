/*
 * The update's compact button at the right end of a problem's bar, which has no sidebar
 * (docs/architecture/updates.md, "The UI"): `Update X` downloads it, the percentage over a filling
 * background while it downloads, then `Restart`. Hovering or focusing it shows the release's notes,
 * as the sidebar's card does. Nothing without the desktop shell, or without an update.
 */
import { Download, ExternalLink, LoaderCircle, RotateCcw, TriangleAlert } from "lucide-react";
import { useId, useRef } from "react";
import { type DesktopBridge, useDesktop } from "./desktop";
import { Ring } from "./UpdateCard";
import { UpdateNotes, useNotes } from "./UpdateNotes";
import {
  type Shown,
  shown,
  shownPercent,
  type UpdateActions,
  useUpdateActions,
  useUpdateState,
} from "./updates";
import "./UpdateButton.css";

export { NOTE_MS, shownPercent } from "./updates";

function BarButton({ state, actions }: { state: Shown; actions: UpdateActions }) {
  const name = `MoreCode ${state.version}`;
  switch (state.kind) {
    case "available":
      return (
        <button
          type="button"
          className="mc-button mc-update-button"
          title={`Download ${name}`}
          onClick={actions.download}
        >
          <span className="mc-update-icon">
            <Download aria-hidden="true" />
            <span className="mc-update-dot" />
          </span>
          <span className="mc-update-text">Update {state.version}</span>
        </button>
      );
    case "downloading": {
      const percent = shownPercent(state.percent);
      const label = `Downloading ${name}: ${percent}%`;
      // There is nothing to press while it downloads. `aria-disabled` rather than `disabled`
      // keeps the button, its name and its notes, in reach of the keyboard.
      return (
        <button
          type="button"
          className="mc-button mc-update-button mc-update-filling"
          aria-disabled="true"
          aria-label={label}
          title={label}
        >
          <span className="mc-update-fill" style={{ width: `${percent}%` }} />
          <span className="mc-update-icon mc-update-narrow-icon">
            <Download aria-hidden="true" />
            <Ring percent={percent} />
          </span>
          <span className="mc-update-text">{percent}%</span>
        </button>
      );
    }
    case "ready":
      return (
        <button
          type="button"
          className="mc-button mc-update-button mc-update-ready"
          title={`Restart to update to ${name}`}
          onClick={actions.restart}
        >
          <RotateCcw aria-hidden="true" />
          <span className="mc-update-text">Restart</span>
        </button>
      );
    case "installing":
      return (
        <button
          type="button"
          className="mc-button mc-update-button"
          title={`Installing ${name}…`}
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
          title={`${name} did not ${state.stage}: ${state.message}. Retry`}
          onClick={actions.retry}
        >
          <TriangleAlert className="mc-update-narrow-icon mc-update-danger" aria-hidden="true" />
          <span className="mc-update-text">Retry</span>
        </button>
      );
  }
}

function BarUpdate({ bridge }: { bridge: DesktopBridge }) {
  const state = useUpdateState(bridge);
  const actions = useUpdateActions(bridge);
  const notes = useNotes();
  const id = useId();
  const anchor = useRef<HTMLDivElement | null>(null);
  if (!shown(state)) return null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover and focus show the notes; the buttons inside do the rest.
    <div className="mc-update" data-state={state.kind} {...notes.holder}>
      {/* Always here, so that what is put in it is read out. */}
      <span className="mc-update-note" role="status">
        {state.kind === "error" ? (
          <>
            <TriangleAlert aria-hidden="true" />
            <span>{state.message}</span>
          </>
        ) : (
          state.kind === "ready" && actions.note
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
          {/* In a narrow window the link is this icon. */}
          <ExternalLink className="mc-update-narrow-icon" aria-hidden="true" />
          <span className="mc-update-text">Release page</span>
        </a>
      )}
      <div ref={anchor} className="mc-update-anchor">
        <BarButton state={state} actions={actions} />
      </div>
      {notes.open && (
        <UpdateNotes
          release={state}
          id={id}
          anchor={anchor}
          placement="below"
          popover={notes.popover}
        />
      )}
    </div>
  );
}

/** The last item of a problem's bar: nothing without the desktop shell, or without an update. */
export function UpdateButton() {
  const bridge = useDesktop();
  return bridge && <BarUpdate bridge={bridge} />;
}
