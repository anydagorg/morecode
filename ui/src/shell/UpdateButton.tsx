/*
 * The update (docs/architecture/updates.md, "The UI"): one round icon button, beside Settings at the
 * foot of the sidebar and at the right end of a problem's bar. It downloads the update, fills a ring
 * while it does, then restarts on it. What it is about, and what the release changes, is in its
 * popover (`UpdateNotes`). Nothing without the desktop shell, or without an update.
 */
import {
  Check,
  CircleArrowUp,
  Download,
  LoaderCircle,
  RotateCw,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type DesktopBridge, useDesktop } from "./desktop";
import { type Placement, UpdateNotes, useNotes } from "./UpdateNotes";
import {
  actionOf,
  buttonName,
  NOTE_MS,
  type Seen,
  shownPercent,
  useSeen,
  useUpdateActions,
} from "./updates";
import "./UpdateButton.css";

/** The filling ring of a download, along the button's edge. */
function Ring({ percent }: { percent: number }) {
  return (
    <svg className="mc-update-ring" viewBox="0 0 32 32" aria-hidden="true">
      <circle className="mc-update-ring-track" cx="16" cy="16" r="14.5" />
      <circle
        className="mc-update-ring-fill"
        cx="16"
        cy="16"
        r="14.5"
        pathLength="100"
        strokeDasharray="100"
        strokeDashoffset={100 - percent}
        transform="rotate(-90 16 16)"
      />
    </svg>
  );
}

function Icon({ state }: { state: Seen }) {
  switch (state.kind) {
    case "available":
      return <CircleArrowUp aria-hidden="true" />;
    case "downloading":
      return (
        <>
          <Download aria-hidden="true" />
          <Ring percent={shownPercent(state.percent)} />
        </>
      );
    case "ready":
      return (
        <>
          <RotateCw aria-hidden="true" />
          <span className="mc-update-badge" aria-hidden="true">
            <Check />
          </span>
        </>
      );
    case "installing":
    case "checking":
      return <LoaderCircle className="mc-spin" aria-hidden="true" />;
    case "error":
      return <TriangleAlert className="mc-update-danger" aria-hidden="true" />;
  }
}

/** Whether the failure has just come, not one that was there when the button was drawn. */
function useFresh(failed: boolean): boolean {
  const before = useRef(failed);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    const came = failed && !before.current;
    before.current = failed;
    if (!came) return;
    setFresh(true);
    const timer = setTimeout(() => setFresh(false), NOTE_MS);
    return () => {
      clearTimeout(timer);
      setFresh(false);
    };
  }, [failed]);
  return fresh;
}

function Control({
  bridge,
  state,
  placement,
}: {
  bridge: DesktopBridge;
  state: Seen;
  placement: Placement;
}) {
  const actions = useUpdateActions(bridge);
  const button = useRef<HTMLButtonElement | null>(null);
  const note = state.kind === "ready" ? actions.note : null;
  const fresh = useFresh(state.kind === "error");
  const said = state.kind === "error" ? state.message : note;
  const notes = useNotes(fresh ? said : note, button);
  const act = actionOf(state, actions);
  return (
    <div className="mc-update" data-state={state.kind} {...notes.holder}>
      {/* The same element in every state, so that a click on it never takes the focus away. */}
      <button
        ref={button}
        type="button"
        className="mc-update-button"
        aria-label={buttonName(state)}
        // `aria-disabled` rather than `disabled` keeps it, and its notes, in reach of the keyboard.
        aria-disabled={act === undefined ? "true" : undefined}
        onClick={() => {
          if (state.kind === "ready") notes.dismiss();
          void act?.();
        }}
      >
        <Icon state={state} />
      </button>
      {notes.open && (
        <UpdateNotes
          state={state}
          note={note}
          brief={notes.brief}
          anchor={button}
          placement={placement}
          popover={notes.popover}
        />
      )}
      {/* Always here, so that what is put in it is read out. */}
      <p className="mc-sr-only" role="status">
        {said}
      </p>
    </div>
  );
}

function Update({ bridge, placement }: { bridge: DesktopBridge; placement: Placement }) {
  const state = useSeen(bridge);
  return state && <Control bridge={bridge} state={state} placement={placement} />;
}

/** `placement`: where its popover goes, over it in the sidebar or below it in a problem's bar. */
export function UpdateButton({ placement }: { placement: Placement }) {
  const bridge = useDesktop();
  return bridge && <Update bridge={bridge} placement={placement} />;
}
