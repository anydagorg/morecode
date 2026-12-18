/*
 * Settings is a modal dialog over whatever screen you are on, which stays as it is behind it:
 * nothing is left or loaded again. The top bar's button and links open it, and `#/settings`, which
 * leads on to where you last were. See docs/architecture/ui.md#settings.
 */

import { X } from "lucide-react";
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, Navigate, useLocation } from "react-router";
import { SETTINGS, TODAY } from "../addresses";
import type { Api } from "../api/client";
import { useApi } from "../api/context";
import { Settings, type SettingsSection } from "../screens/Settings";

interface SettingsControl {
  /** Opens the dialog, at a section; `from` is what gets the focus back when it closes. */
  readonly open: (section?: SettingsSection, from?: HTMLElement) => void;
}

const SettingsContext = createContext<SettingsControl | null>(null);

export function useSettings(): SettingsControl {
  const control = useContext(SettingsContext);
  if (!control) throw new Error("useSettings needs a SettingsProvider above it");
  return control;
}

/** What Tab can reach, in the order it does. */
function tabbable(box: HTMLElement): HTMLElement[] {
  const all = box.querySelectorAll<HTMLElement>(
    'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])',
  );
  return [...all].filter((element) => {
    if (element.matches(":disabled")) return false;
    // Of a group of radios, Tab only reaches the one that is checked.
    if (!(element instanceof HTMLInputElement) || element.type !== "radio") return true;
    if (element.checked) return true;
    return !box.querySelector(`input[type="radio"][name="${element.name}"]:checked`);
  });
}

function Dialog({
  section,
  opener,
  onClose,
}: {
  section: SettingsSection | undefined;
  opener: HTMLElement | undefined;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  /** A press that began outside, and has not come in since. */
  const outside = useRef(false);

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!box) return;
    box.showModal();
    return () => {
      box.close();
      // What opened it, or the button that would: the address opens it with neither.
      const back = opener?.isConnected
        ? opener
        : document.querySelector<HTMLElement>("[data-settings-button]");
      back?.focus({ preventScroll: true });
    };
  }, [opener]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const box = dialog.current;
      if (!box) return;
      if (event.key === "Escape") {
        // Nothing behind gets this Escape, and it works wherever the focus has gone.
        event.preventDefault();
        event.stopPropagation();
        onClose();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        // Not Format, which is behind, and not the browser's Save either.
        event.preventDefault();
      } else if (event.key === "Tab") {
        // The browser would go on to its own bar: round to the other end instead.
        const all = tabbable(box);
        const [first, last] = [all[0], all[all.length - 1]];
        const at = document.activeElement;
        const past = event.shiftKey ? at === first || at === box : at === last;
        if (!past) return;
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const onBackdrop = (event: MouseEvent) => event.target === event.currentTarget;

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape and the close button are the keyboard's.
    <dialog
      ref={dialog}
      className="mc-settings-dialog"
      aria-labelledby="mc-settings-title"
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A press closes it only if it began and ended outside: a drag out of the dialog does not.
      onPointerDown={(event) => {
        outside.current = onBackdrop(event);
      }}
      onPointerUp={(event) => {
        outside.current &&= onBackdrop(event);
      }}
      onClick={(event) => {
        if (outside.current && onBackdrop(event)) onClose();
        outside.current = false;
      }}
    >
      <div className="mc-settings-head">
        <h1 id="mc-settings-title">Settings</h1>
        <button
          type="button"
          className="mc-settings-close"
          aria-label="Close settings"
          title="Close (Esc)"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <Settings section={section} />
    </dialog>
  );
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ section?: SettingsSection; from?: HTMLElement } | null>(
    null,
  );
  const open = useCallback<SettingsControl["open"]>((section, from) => {
    setShown({ ...(section && { section }), ...(from && { from }) });
  }, []);
  const close = useCallback(() => setShown(null), []);
  const control = useMemo(() => ({ open }), [open]);
  return (
    <SettingsContext value={control}>
      {children}
      {shown && <Dialog section={shown.section} opener={shown.from} onClose={close} />}
    </SettingsContext>
  );
}

/** A link to the settings, which opens the dialog here, at `section`, and leaves the screen be. */
export function SettingsLink({
  section,
  children,
}: {
  section: SettingsSection;
  children: ReactNode;
}) {
  const settings = useContext(SettingsContext);
  return (
    <Link
      to={SETTINGS}
      onClick={(event) => {
        // With a modifier it is the browser's, as any link.
        if (!settings || event.button !== 0) return;
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        settings.open(section, event.currentTarget);
      }}
    >
      {children}
    </Link>
  );
}

/** The last address that showed a screen, for `#/settings` to lead on to. */
const places = new WeakMap<Api, string>();

export function useRememberPlace(): void {
  const api = useApi();
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (pathname !== "/" && pathname !== "/settings") places.set(api, pathname + search);
  }, [api, pathname, search]);
}

/** `#/settings`: where you last were, or Today, with the dialog over it. */
export function SettingsAddress() {
  const api = useApi();
  const { open } = useSettings();
  useEffect(() => open(), [open]);
  return <Navigate to={places.get(api) ?? TODAY} replace />;
}
