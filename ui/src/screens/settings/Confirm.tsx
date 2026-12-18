import { type ReactNode, useEffect, useId, useRef } from "react";

/**
 * A question in a modal dialog, over the page: a title, what it says, and Cancel beside the action.
 * Escape and Cancel close it; a press outside it does not, so that a slip does not drop what was
 * typed. The focus goes to `autoFocus`'s element, or Cancel, and back to what opened it.
 */
export function Confirm({
  title,
  children,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    const opener = document.activeElement;
    box.showModal();
    // The first thing marked, or the first control.
    box.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      box.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="mc-settings-confirm"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}
