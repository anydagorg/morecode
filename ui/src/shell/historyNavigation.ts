/*
 * Back and Forward in the app's history from the keyboard and the mouse. The desktop app has no
 * menu bar and no browser chrome, so nothing else moves through the history there
 * (docs/architecture/ui.md, "Back and Forward").
 */
import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useDesktop } from "./desktop";
import { listenKeys } from "./shortcuts";

/** The mouse's back and forward buttons, as `MouseEvent.button` numbers them. */
export const MOUSE_BACK = 3;
export const MOUSE_FORWARD = 4;

/**
 * Where an Alt+Left or Alt+Right goes: -1 for Back, 1 for Forward, 0 for any other key, or when the
 * focus is in the editor, whose own keys they stay (CodeMirror moves the cursor with them).
 */
export function keyStep(event: KeyboardEvent): -1 | 0 | 1 {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return 0;
  if (event.defaultPrevented) return 0;
  if (event.target instanceof Element && event.target.closest(".cm-editor")) return 0;
  if (event.key === "ArrowLeft") return -1;
  if (event.key === "ArrowRight") return 1;
  return 0;
}

/** Where a mouse button goes: -1 for its back button, 1 for its forward button, else 0. */
export function mouseStep(event: MouseEvent): -1 | 0 | 1 {
  if (event.button === MOUSE_BACK) return -1;
  if (event.button === MOUSE_FORWARD) return 1;
  return 0;
}

/**
 * Alt+Left and Alt+Right, anywhere but in the editor, and the mouse's back and forward buttons,
 * in the desktop app only: a browser moves by those buttons itself, and handling them here too
 * would go back twice. The keys are caught in a browser as well, with the browser's own step
 * cancelled, so each press is one step wherever it runs.
 */
export function useHistoryNavigation(): void {
  const navigate = useNavigate();
  const desktop = useDesktop() !== null;

  useEffect(() => {
    return listenKeys((event) => {
      const step = keyStep(event);
      if (step === 0) return;
      event.preventDefault();
      void navigate(step);
    });
  }, [navigate]);

  useEffect(() => {
    if (!desktop) return;
    const onMouse = (event: MouseEvent) => {
      const step = mouseStep(event);
      if (step === 0) return;
      // The press is ours: no autoscroll or any other action of the button.
      event.preventDefault();
      // Acting on the release matches the browser, and leaves the press and the click alone.
      if (event.type === "mouseup") void navigate(step);
    };
    window.addEventListener("mousedown", onMouse);
    window.addEventListener("mouseup", onMouse);
    window.addEventListener("auxclick", onMouse);
    return () => {
      window.removeEventListener("mousedown", onMouse);
      window.removeEventListener("mouseup", onMouse);
      window.removeEventListener("auxclick", onMouse);
    };
  }, [desktop, navigate]);
}
