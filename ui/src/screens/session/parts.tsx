/* The parts a card session and a quiz share: the frame, the bar of progress and the keys. */
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { listenKeys } from "../../shell/shortcuts";

/** The screen's box, which scrolls by itself in a short window: the document never does. */
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="mc-session">
      <div className="mc-session-inner">{children}</div>
    </div>
  );
}

/**
 * A 4 px bar in the action colour with "4 of 14" at its end: the one place that says the count (C7),
 * so it is also what a screen reader hears when the next one comes.
 */
export function Progress({ at, of, label }: { at: number; of: number; label: string }) {
  return (
    <div className="mc-session-progress">
      <div
        className="mc-session-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={of}
        aria-valuenow={at}
      >
        <span style={{ width: `${of === 0 ? 0 : Math.min(100, (at / of) * 100)}%` }} />
      </div>
      <span className="mc-session-position" aria-live="polite">
        {at} of {of}
      </span>
    </div>
  );
}

/**
 * A key, shown once on the button it presses: `<kbd>Space</kbd>`. It is hidden from a screen reader,
 * which reads the button's name and then the key from the button's `aria-keyshortcuts`.
 */
export const Key = ({ children }: { children: ReactNode }) => (
  // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a <kbd> is not focusable; the rule takes it for a control.
  <kbd className="mc-session-key" aria-hidden="true">
    {children}
  </kbd>
);

/** Whether a key press is for the screen: the page's own, not typed in a field or at the bar. */
function forScreen(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.repeat) return false;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
  const { target } = event;
  if (!(target instanceof Element)) return true;
  if (target === document.body) return true;
  // A choice's radio button is the screen's own; a field is for what is typed in it.
  if (target.closest("input:not([type='radio']), textarea, select, [contenteditable='true']")) {
    return false;
  }
  return target.closest(".mc-session") !== null;
}

/**
 * The screen's keys, by `event.key` ("1", " ", "Enter", "a"): a handler answers whether it used the
 * key, and then the browser's own action (a scroll, a click on a focused button) is not done as well.
 */
export function useScreenKeys(handlers: Readonly<Record<string, () => boolean>>) {
  // The latest handlers, as soon as they are drawn: a key that comes right after what it follows
  // (Enter right after the check's answer) must find the state that answer made.
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  }, [handlers]);
  useEffect(
    () =>
      listenKeys((event) => {
        if (!forScreen(event)) return;
        const used =
          latest.current[event.key.length === 1 ? event.key.toLowerCase() : event.key]?.();
        if (used) event.preventDefault();
      }),
    [],
  );
}
