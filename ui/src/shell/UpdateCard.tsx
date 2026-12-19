/*
 * The update at the foot of the sidebar, over Settings (docs/architecture/updates.md, "The UI"):
 * one quiet line while there is nothing to do, with Check; a card from the moment an update is
 * found, which downloads it on Download, shows the download and then Restart to update. In the
 * rail (under 900 px of window) it is one icon button. Hovering or focusing either shows the
 * release's notes (`UpdateNotes`). Nothing without the desktop shell.
 */
import {
  Check,
  Download,
  ExternalLink,
  LoaderCircle,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useId, useRef, useState } from "react";
import { type DesktopBridge, type UpdateState, useDesktop } from "./desktop";
import { type Placement, UpdateNotes, useNotes } from "./UpdateNotes";
import {
  megabytes,
  progressOf,
  type Shown,
  shown,
  shownPercent,
  type UpdateActions,
  useUpdateActions,
  useUpdateState,
} from "./updates";
import "./UpdateButton.css";

/** The sidebar is a rail of icons under this (Sidebar.css). */
export const RAIL = "(max-width: 900px)";

function useRail(): boolean {
  const [rail, setRail] = useState(() => window.matchMedia?.(RAIL).matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.(RAIL);
    if (!query) return;
    const change = () => setRail(query.matches);
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return rail;
}

/** The filling ring of a download, around an icon. */
export function Ring({ percent }: { percent: number }) {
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

/** The release's notes beside what holds them, while hovered or focused. */
function WithNotes({
  state,
  placement,
  className,
  anchor,
  children,
}: {
  state: Shown;
  placement: Placement;
  className: string;
  /** What the popover is placed from; the holder itself when not given. */
  anchor?: RefObject<HTMLElement | null>;
  children: (notes: { id: string; open: boolean; show: () => void }) => ReactNode;
}) {
  const notes = useNotes();
  const id = useId();
  const holder = useRef<HTMLDivElement | null>(null);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover and focus show the notes; the buttons inside do the rest.
    <div ref={holder} className={className} data-state={state.kind} {...notes.holder}>
      {children({ id, open: notes.open, show: notes.show })}
      {notes.open && (
        <UpdateNotes
          release={state}
          id={id}
          anchor={anchor ?? holder}
          placement={placement}
          popover={notes.popover}
        />
      )}
    </div>
  );
}

/** The idle line, or what is under way before anything is found. */
function Line({
  state,
  actions,
  appVersion,
}: {
  state: Extract<UpdateState, { kind: "idle" | "checking" }>;
  actions: UpdateActions;
  appVersion: string;
}) {
  if (state.kind === "checking") {
    return (
      <p className="mc-update-line" role="status">
        <LoaderCircle className="mc-spin" aria-hidden="true" />
        <span>Checking for updates…</span>
      </p>
    );
  }
  const { checked } = actions;
  if (checked?.kind === "latest") {
    return (
      <p className="mc-update-line" role="status">
        <Check aria-hidden="true" />
        <span>MoreCode {appVersion} is the latest</span>
      </p>
    );
  }
  if (checked?.kind === "failed") {
    return (
      <p className="mc-update-line mc-update-line-failed" role="status">
        <span>Could not check: {checked.message}</span>
      </p>
    );
  }
  return (
    <p className="mc-update-line" role="status">
      <span>{state.checkedAt === null ? "Not checked yet" : "Up to date"}</span>
      <span aria-hidden="true"> · </span>
      <button type="button" className="mc-update-link" onClick={actions.check}>
        Check
      </button>
    </p>
  );
}

/** The card: the version, what is happening to it, and its one button. */
function Card({ state, actions }: { state: Shown; actions: UpdateActions }) {
  const head = useRef<HTMLDivElement | null>(null);
  const title = `MoreCode ${state.version}`;
  return (
    <WithNotes state={state} placement="over" className="mc-update-card" anchor={head}>
      {({ id, open, show }) => (
        <>
          <div ref={head} className="mc-update-card-head">
            <p className="mc-update-card-title">{title}</p>
            {state.kind === "available" && (
              <p className="mc-update-card-line">
                {state.size !== null && <span>{megabytes(state.size)} · </span>}
                <button
                  type="button"
                  className="mc-update-link"
                  aria-expanded={open}
                  aria-controls={open ? id : undefined}
                  onClick={show}
                >
                  What's new
                </button>
              </p>
            )}
            {state.kind === "downloading" && (
              <>
                <div
                  className="mc-update-bar"
                  role="progressbar"
                  aria-label={`Downloading ${title}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={shownPercent(state.percent)}
                >
                  <div
                    className="mc-update-bar-fill"
                    style={{ width: `${shownPercent(state.percent)}%` }}
                  />
                </div>
                <p className="mc-update-card-line">Downloading · {progressOf(state)}</p>
              </>
            )}
            {(state.kind === "ready" || state.kind === "installing") && (
              <p className="mc-update-card-line">Downloaded. It takes a few seconds.</p>
            )}
            {state.kind === "error" && (
              <p className="mc-update-card-line mc-update-card-error">{state.message}</p>
            )}
          </div>
          {state.kind === "available" && (
            <button
              type="button"
              className="mc-button mc-button-primary mc-update-action"
              onClick={actions.download}
            >
              <Download aria-hidden="true" />
              Download
            </button>
          )}
          {state.kind === "ready" && (
            <button
              type="button"
              className="mc-button mc-button-primary mc-update-action"
              onClick={actions.restart}
            >
              <RotateCcw aria-hidden="true" />
              Restart to update
            </button>
          )}
          {state.kind === "installing" && (
            <button type="button" className="mc-button mc-update-action" disabled>
              <LoaderCircle className="mc-spin" aria-hidden="true" />
              Installing…
            </button>
          )}
          {state.kind === "error" && (
            <div className="mc-update-card-actions">
              <button
                type="button"
                className="mc-button mc-update-action mc-update-retry"
                onClick={actions.retry}
              >
                <TriangleAlert aria-hidden="true" />
                Retry
              </button>
              {state.releasePage !== undefined && (
                <a
                  className="mc-update-link"
                  href={state.releasePage}
                  target="_blank"
                  rel="noreferrer"
                >
                  Release page
                </a>
              )}
            </div>
          )}
          {/* Always here, so that what is put in it is read out. */}
          <p className="mc-update-card-note" role="status">
            {state.kind === "ready" && actions.note}
          </p>
        </>
      )}
    </WithNotes>
  );
}

/** What the rail's button says, as its title and its accessible name. */
export function railName(state: Shown): string {
  const name = `MoreCode ${state.version}`;
  switch (state.kind) {
    case "available":
      return `${name} is available: Download`;
    case "downloading":
      return `Downloading ${name}: ${shownPercent(state.percent)}%`;
    case "ready":
      return `Restart to update to ${name}`;
    case "installing":
      return `Installing ${name}…`;
    case "error":
      return `${name} did not ${state.stage}: ${state.message}. Retry`;
  }
}

/** The rail's one icon button: a dot, the filling ring, the restart icon. */
function RailButton({ state, actions }: { state: Shown; actions: UpdateActions }) {
  const button = useRef<HTMLButtonElement | null>(null);
  const name = railName(state);
  const act =
    state.kind === "available"
      ? actions.download
      : state.kind === "ready"
        ? actions.restart
        : state.kind === "error"
          ? actions.retry
          : undefined;
  return (
    <WithNotes state={state} placement="beside" className="mc-update-rail" anchor={button}>
      {() => (
        <>
          <button
            ref={button}
            type="button"
            className="mc-side-item mc-update-rail-button"
            title={name}
            aria-label={name}
            // `aria-disabled` rather than `disabled` keeps it, and its notes, in reach of the keyboard.
            aria-disabled={act === undefined ? "true" : undefined}
            onClick={act}
          >
            <span className="mc-update-icon">
              {state.kind === "available" && (
                <>
                  <Download aria-hidden="true" />
                  <span className="mc-update-dot" />
                </>
              )}
              {state.kind === "downloading" && (
                <>
                  <Download aria-hidden="true" />
                  <Ring percent={shownPercent(state.percent)} />
                </>
              )}
              {state.kind === "ready" && <RotateCcw aria-hidden="true" />}
              {state.kind === "installing" && (
                <LoaderCircle className="mc-spin" aria-hidden="true" />
              )}
              {state.kind === "error" && (
                <TriangleAlert className="mc-update-danger" aria-hidden="true" />
              )}
            </span>
          </button>
          {state.kind === "error" && state.releasePage !== undefined && (
            <a
              className="mc-side-item mc-update-rail-button"
              href={state.releasePage}
              target="_blank"
              rel="noreferrer"
              title="Release page"
              aria-label="Release page"
            >
              <ExternalLink className="mc-update-danger" aria-hidden="true" />
            </a>
          )}
          {/* A refused restart, said beside the rail's foot: the rail is too narrow for it. */}
          <p className="mc-update-rail-note" role="status">
            {state.kind === "ready" && actions.note}
          </p>
        </>
      )}
    </WithNotes>
  );
}

function SidebarUpdate({ bridge }: { bridge: DesktopBridge }) {
  const state = useUpdateState(bridge);
  const actions = useUpdateActions(bridge);
  const rail = useRail();
  if (shown(state)) {
    return rail ? (
      <RailButton state={state} actions={actions} />
    ) : (
      <Card state={state} actions={actions} />
    );
  }
  if (rail || (state?.kind !== "idle" && state?.kind !== "checking")) return null;
  return <Line state={state} actions={actions} appVersion={bridge.appVersion} />;
}

/** The foot of the sidebar, over Settings: nothing without the desktop shell. */
export function UpdateCard() {
  const bridge = useDesktop();
  return bridge && <SidebarUpdate bridge={bridge} />;
}
