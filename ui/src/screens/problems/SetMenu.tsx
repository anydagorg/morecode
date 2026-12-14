import { Check, ChevronDown, Plus } from "lucide-react";
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { ListNameForm } from "./ListNameForm";
import type { SetSummary } from "./sets";
import "./lists.css";

const ITEMS = '[role="menuitemradio"], [role="menuitem"]';

/** One choice of the menu: All problems or a set. */
interface Choice {
  readonly id: string;
  readonly title: string;
  readonly counts?: SetSummary["counts"];
}

/**
 * The problem set picker: a button that shows the picked set's name, opening a menu of All
 * problems, the built-in sets and yours with their progress, and New problem set. Its keys are
 * the ARIA menu's, and while it is open the table's own keys are off.
 */
export function SetMenu({
  sets,
  value,
  onChange,
  onCreate,
  onOpenChange,
}: {
  sets: readonly SetSummary[];
  /** The picked set's id; empty is All problems. */
  value: string;
  onChange: (id: string) => void;
  onCreate: (title: string) => Promise<void>;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const newItem = useRef<HTMLButtonElement>(null);
  const focusNew = useRef(false);
  const selected = sets.find((set) => set.id === value);
  const label = value === "" ? "All problems" : (selected?.title ?? value);
  const builtIn = sets.filter((set) => set.pack !== null);
  const own = sets.filter((set) => set.pack === null);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  const close = useCallback((restore: boolean) => {
    setOpen(false);
    setNaming(false);
    if (restore && trigger.current?.isConnected) trigger.current.focus();
  }, []);

  const openMenu = useCallback(() => {
    setNaming(false);
    setOpen(true);
  }, []);

  // Opening puts the focus on the picked choice; leaving the name form puts it back on New.
  useEffect(() => {
    if (!open || naming) return;
    if (focusNew.current) {
      focusNew.current = false;
      newItem.current?.focus();
      return;
    }
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>(ITEMS) ?? []);
    const picked = items.find((item) => item.dataset.set === value) ?? items[0];
    picked?.focus({ preventScroll: true });
  }, [open, naming, value]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open, close]);

  const pick = (id: string) => {
    onChange(id);
    close(true);
  };

  const create = async (title: string) => {
    await onCreate(title);
    close(true);
  };

  const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      if (!open) openMenu();
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      if (!open) openMenu();
    }
  };

  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
      return;
    }
    // The name form's own buttons: Tab goes through them, and Enter and Space press them.
    if (target.closest("form")) return;
    if (event.key === "Tab") {
      event.preventDefault();
      close(true);
      return;
    }
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>(ITEMS) ?? []);
    if (items.length === 0) return;
    const current =
      target.closest<HTMLElement>(ITEMS) ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const at = current ? items.indexOf(current) : -1;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(at + 1 + items.length) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(at - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Enter" || event.key === " ") {
      const item = target.closest<HTMLElement>(ITEMS);
      if (!item) return;
      event.preventDefault();
      item.click();
    } else if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
      if (!/\p{L}/u.test(event.key)) return;
      const letter = event.key.toLowerCase();
      for (let step = 1; step <= items.length; step += 1) {
        const item = items[(at + step + items.length) % items.length];
        const title = item?.dataset.title ?? "";
        if (title.toLowerCase().startsWith(letter)) {
          event.preventDefault();
          item?.focus();
          break;
        }
      }
    }
  };

  const option = (choice: Choice) => {
    const checked = choice.id === value;
    const counts = choice.counts;
    const total = counts?.total ?? 0;
    const percent = total > 0 && counts ? Math.min(100, (counts.solved / total) * 100) : 0;
    return (
      <button
        key={choice.id || "all"}
        type="button"
        role="menuitemradio"
        aria-checked={checked}
        aria-label={counts ? `${choice.title}, ${counts.solved} of ${counts.total}` : choice.title}
        data-set={choice.id}
        data-title={choice.title}
        tabIndex={-1}
        className="mc-set-option"
        onClick={() => pick(choice.id)}
      >
        <span className="mc-set-option-check" aria-hidden="true">
          {checked && <Check />}
        </span>
        <span className="mc-set-option-title">{choice.title}</span>
        {counts && (
          <>
            <span className="mc-set-bar" aria-hidden="true">
              <span style={{ width: `${percent}%` }} />
            </span>
            <span className="mc-set-option-count">
              {counts.solved} of {counts.total}
            </span>
          </>
        )}
      </button>
    );
  };

  return (
    <div className="mc-set-picker" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="mc-set-trigger"
        aria-label={`Problem set: ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={onTriggerKey}
      >
        <span className="mc-set-trigger-label">{label}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={menu}
          className="mc-set-menu"
          role="menu"
          aria-label="Problem set"
          onKeyDown={onMenuKey}
        >
          {option({ id: "", title: "All problems" })}
          {builtIn.length > 0 && (
            <fieldset className="mc-set-menu-group">
              <legend className="mc-set-menu-heading">Built in</legend>
              {builtIn.map((set) => option({ id: set.id, title: set.title, counts: set.counts }))}
            </fieldset>
          )}
          {own.length > 0 && (
            <fieldset className="mc-set-menu-group">
              <legend className="mc-set-menu-heading">Yours</legend>
              {own.map((set) => option({ id: set.id, title: set.title, counts: set.counts }))}
            </fieldset>
          )}
          {naming ? (
            <ListNameForm
              action="Create"
              onSubmit={create}
              onCancel={() => {
                focusNew.current = true;
                setNaming(false);
              }}
            />
          ) : (
            <button
              ref={newItem}
              type="button"
              role="menuitem"
              data-title="New problem set"
              tabIndex={-1}
              className="mc-set-option mc-set-new"
              onClick={() => setNaming(true)}
            >
              <Plus aria-hidden="true" />
              New problem set
            </button>
          )}
        </div>
      )}
    </div>
  );
}
