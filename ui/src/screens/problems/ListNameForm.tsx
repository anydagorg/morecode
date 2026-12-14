import { type FormEvent, useEffect, useRef, useState } from "react";
import "./lists.css";

/** The one field of a problem set: its name. Escape cancels; a refusal is shown beside it. */
export function ListNameForm({
  initial = "",
  action,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  /** What the button says. */
  action: string;
  /** Closes the form when it succeeds. */
  onSubmit: (title: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial);
  const [error, setError] = useState<string>();
  const sending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || sending.current) return;
    sending.current = true;
    setError(undefined);
    try {
      await onSubmit(title.trim());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
    sending.current = false;
  };

  return (
    <form className="mc-list-form" onSubmit={(event) => void submit(event)}>
      <input
        ref={input}
        aria-label="Problem set name"
        placeholder="Problem set name"
        autoComplete="off"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }}
      />
      <button type="submit" className="mc-button">
        {action}
      </button>
      <button type="button" className="mc-button" onClick={onCancel}>
        Cancel
      </button>
      {error && (
        <span className="mc-list-error" role="alert">
          {error}
        </span>
      )}
    </form>
  );
}
