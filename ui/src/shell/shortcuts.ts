/*
 * The app's shortcuts are caught on the window, some before anything else sees the key. While a
 * modal dialog is open they are for what is behind it, so they do nothing: every one is attached
 * with `listenKeys`. The text size keys (TextSize.tsx) are the exception, and go on working.
 */

/** The modal `<dialog>` that is open, if one is. A popover with `role="dialog"` is not one. */
export const openModal = () => document.querySelector("dialog[open]");

/** A key listener that is not told while a modal dialog is open. Returns what removes it. */
export function listenKeys(
  listener: (event: KeyboardEvent) => void,
  options: { readonly capture?: boolean; readonly target?: Window | Document } = {},
): () => void {
  const { capture = false, target = window } = options;
  const on = (event: Event) => {
    if (!openModal()) listener(event as KeyboardEvent);
  };
  target.addEventListener("keydown", on, capture);
  return () => target.removeEventListener("keydown", on, capture);
}
