/*
 * The quick panel: what the Settings button opens, at the foot of the sidebar or in a problem's bar.
 * The theme, the two text sizes and hidden topics, which change at once as on the Settings page, and
 * "All settings", which goes to the page (screens/Settings.tsx) for the rest. It is not modal:
 * Escape (caught on the window), Tab past either end, a press elsewhere and a resize close it.
 * See docs/architecture/ui.md#the-quick-panel.
 */
import { Minus, Plus } from "lucide-react";
import { type KeyboardEvent, useCallback, useEffect, useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useApi } from "../api/context";
import { readBlind } from "../blind";
import { useBlindSwitch, useThemePick } from "../screens/settings/hooks";
import { ThemeDot } from "../screens/settings/ThemeLook";
import { APP } from "../theme/sizes";
import { SYSTEM, themes } from "../theme/themes";
import { listenKeys } from "./shortcuts";
import { useTextSize } from "./TextSize";
import { useLoad } from "./useLoad";
import { ZoomControl } from "./ZoomControl";
import "./QuickSettings.css";

const GAP = 4;
const MARGIN = 8;

/** `paper-dark` → `Paper dark`. */
const label = (name: string) =>
  name === SYSTEM ? "System" : name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " ");

/** Under the button, its right edge on the button's; or beside it, its foot on the button's. */
export type Placement = "below" | "beside";

export function QuickSettings({
  anchor,
  onClose,
  onAll,
  placement = "below",
}: {
  anchor: HTMLElement;
  onClose: () => void;
  /** "All settings": the panel closes and the dialog opens. */
  onAll: () => void;
  placement?: Placement;
}) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const close = useCallback(() => {
    onClose();
    if (anchor.isConnected) anchor.focus();
  }, [anchor, onClose]);

  // Where `placement` says, and inside the window.
  useLayoutEffect(() => {
    const panel = box.current;
    if (!panel) return;
    const at = anchor.getBoundingClientRect();
    if (placement === "beside") {
      panel.style.left = `${at.right + GAP}px`;
      panel.style.bottom = `${Math.max(MARGIN, window.innerHeight - at.bottom)}px`;
    } else {
      panel.style.top = `${at.bottom + GAP}px`;
      panel.style.right = `${Math.max(MARGIN, window.innerWidth - at.right)}px`;
    }
    const first =
      panel.querySelector<HTMLElement>("input:checked") ??
      panel.querySelector<HTMLElement>("input");
    (first ?? panel).focus({ preventScroll: true });
  }, [anchor, placement]);

  useEffect(() => {
    // The button is left out: its own press closes the panel.
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !anchor.contains(target)) onClose();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", onClose);
    };
  }, [anchor, onClose]);

  useEffect(() => {
    // Escape is the panel's while it is open, wherever the focus has gone: a control disabled
    // under it leaves the focus on the body. Nothing behind it gets the key.
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    return listenKeys(onKey, { capture: true });
  }, [close]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") return;
    const fields = [...(box.current?.querySelectorAll<HTMLElement>("input, button") ?? [])].filter(
      (field) =>
        !field.matches(":disabled") &&
        !(field instanceof HTMLInputElement && field.type === "radio" && !field.checked),
    );
    const edge = fields[event.shiftKey ? 0 : fields.length - 1];
    if (edge && event.target !== edge) return;
    event.preventDefault();
    close();
  };

  return createPortal(
    <div
      ref={box}
      id="mc-quick-settings"
      className="mc-quick"
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <h2 id={titleId} className="mc-quick-sr">
        Quick settings
      </h2>
      <Theme />
      <Sizes />
      <Blind />
      <div className="mc-quick-foot">
        <button type="button" className="mc-quick-all" onClick={onAll}>
          All settings
        </button>
      </div>
    </div>,
    document.body,
  );
}

function Theme() {
  const { choice, pick, error } = useThemePick();
  return (
    <fieldset className="mc-quick-themes">
      <legend className="mc-quick-label">Theme</legend>
      <div>
        {[SYSTEM, ...themes.map((theme) => theme.name)].map((name) => (
          <label key={name} className="mc-quick-theme">
            <input
              type="radio"
              name="quick-theme"
              value={name}
              checked={choice === name}
              onChange={() => void pick(name)}
            />
            <ThemeDot choice={name} />
            {label(name)}
          </label>
        ))}
      </div>
      {error && (
        <p className="mc-quick-refusal" role="alert">
          The server did not save that: {error}
        </p>
      )}
    </fieldset>
  );
}

function Sizes() {
  const { app, step, error } = useTextSize();
  return (
    <>
      <div className="mc-quick-row">
        <span id="mc-quick-app">App text</span>
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would not lie in the row. */}
        <span className="mc-zoom" role="group" aria-labelledby="mc-quick-app">
          <button
            type="button"
            aria-label="Smaller app text"
            disabled={app <= (APP[0] ?? app)}
            onClick={() => step("app", -1)}
          >
            <Minus aria-hidden="true" />
          </button>
          <output className="mc-zoom-size">{app}%</output>
          <button
            type="button"
            aria-label="Larger app text"
            disabled={app >= (APP[APP.length - 1] ?? app)}
            onClick={() => step("app", 1)}
          >
            <Plus aria-hidden="true" />
          </button>
        </span>
      </div>
      <div className="mc-quick-row">
        <span>Code</span>
        <ZoomControl />
      </div>
      {error && (
        <p className="mc-quick-refusal" role="alert">
          The server did not save that: {error}
        </p>
      )}
    </>
  );
}

/** The switch, once the setting is read; until then it is there but cannot be pressed. */
function Blind() {
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => readBlind(api, signal), [api]);
  const state = useLoad(load);
  if (state.status === "ready") return <BlindSwitch blind={state.data} />;
  return (
    <label className="mc-quick-row">
      <span>Hide topics until solved</span>
      <input
        type="checkbox"
        role="switch"
        className="mc-quick-switch"
        disabled
        checked={false}
        aria-checked={false}
        readOnly
      />
    </label>
  );
}

function BlindSwitch({ blind }: { blind: boolean }) {
  const { on, change, error } = useBlindSwitch(blind);
  return (
    <>
      <label className="mc-quick-row">
        <span>Hide topics until solved</span>
        <input
          type="checkbox"
          role="switch"
          className="mc-quick-switch"
          checked={on}
          aria-checked={on}
          onChange={(event) => void change(event.currentTarget.checked)}
        />
      </label>
      {error && (
        <p className="mc-quick-refusal" role="alert">
          The server did not save that: {error}
        </p>
      )}
    </>
  );
}
