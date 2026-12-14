import { Plus } from "lucide-react";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useApi } from "../../api/context";
import { useLoad } from "../../shell/useLoad";
import { ListNameForm } from "./ListNameForm";
import { addToList, createList, fetchSet, fetchSets, holds, removeFromList } from "./sets";
import "./lists.css";

interface List {
  readonly id: string;
  readonly title: string;
  readonly member: boolean;
}

const GAP = 4;
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Your problem sets, with a checkbox each for whether this problem is in it, and "New problem
 * set". It is drawn over the page, beside `anchor`: the table's cells would clip it. Escape, Tab
 * past either end and a click elsewhere close it.
 */
export function ListsPopover({
  slug,
  title,
  anchor,
  onClose,
  onChanged,
}: {
  slug: string;
  title: string;
  anchor: HTMLElement;
  onClose: () => void;
  /** A list was made, or the problem went into or out of one. */
  onChanged?: () => void;
}) {
  const api = useApi();
  const box = useRef<HTMLDivElement>(null);
  const headingId = useId();
  // The list of sets does not say what each holds, so each of yours is read.
  const load = useCallback(
    async (signal: AbortSignal) => {
      const own = (await fetchSets(api, signal)).filter((set) => set.pack === null);
      const sets = await Promise.all(own.map((set) => fetchSet(api, set.id)));
      return sets.map((set) => ({ id: set.id, title: set.title, member: holds(set, slug) }));
    },
    [api, slug],
  );
  const result = useLoad(load);

  const close = useCallback(() => {
    onClose();
    if (anchor.isConnected) anchor.focus();
  }, [anchor, onClose]);

  useLayoutEffect(() => {
    const popover = box.current;
    if (!popover) return;
    const at = anchor.getBoundingClientRect();
    const margin = 8;
    const width = popover.offsetWidth;
    // Towards the middle of the window, where there is room, and kept inside its edges.
    if (at.left < window.innerWidth / 2) {
      const left = Math.max(margin, Math.min(at.left, window.innerWidth - width - margin));
      popover.style.left = `${left}px`;
    } else {
      const right = Math.max(
        margin,
        Math.min(window.innerWidth - at.right, window.innerWidth - width - margin),
      );
      popover.style.right = `${right}px`;
    }
    const below = at.top < window.innerHeight / 2;
    if (below) popover.style.top = `${at.bottom + GAP}px`;
    else popover.style.bottom = `${window.innerHeight - at.top + GAP}px`;
    // Until the lists are read, the keys have somewhere to go.
    popover.focus({ preventScroll: true });
  }, [anchor]);

  useEffect(() => {
    // A click elsewhere takes the focus with it, so it is not sent back to the anchor.
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !anchor.contains(target)) onClose();
    };
    // Scrolling or resizing the page moves the anchor away.
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("wheel", outside, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("wheel", outside, true);
      window.removeEventListener("resize", onClose);
    };
  }, [anchor, onClose]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab") return;
    const fields = box.current?.querySelectorAll("input, button") ?? [];
    const edge = fields[event.shiftKey ? 0 : fields.length - 1];
    if (edge && event.target !== edge) return;
    event.preventDefault();
    close();
  };

  return createPortal(
    <div
      ref={box}
      className="mc-popover"
      role="dialog"
      aria-labelledby={headingId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <h2 id={headingId} className="mc-popover-title">
        Save to a problem set
      </h2>
      <span className="mc-sr-only">{title}</span>
      {result.status === "loading" && <p className="mc-popover-note">Loading…</p>}
      {result.status === "error" && (
        <p className="mc-list-error" role="alert">
          Could not read your problem sets: {result.error.message}
        </p>
      )}
      {result.status === "ready" && (
        <Lists slug={slug} read={result.data} box={box} onChanged={onChanged} />
      )}
    </div>,
    document.body,
  );
}

function Lists({
  slug,
  read,
  box,
  onChanged,
}: {
  slug: string;
  read: readonly List[];
  box: React.RefObject<HTMLDivElement | null>;
  onChanged: (() => void) | undefined;
}) {
  const api = useApi();
  const [lists, setLists] = useState(read);
  const [naming, setNaming] = useState(false);
  const [error, setError] = useState<string>();
  const newList = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);

  useEffect(() => box.current?.querySelector<HTMLElement>("input, button")?.focus(), [box]);
  useEffect(() => {
    if (!naming && cancelled.current) newList.current?.focus();
    cancelled.current = false;
  }, [naming]);

  const show = (id: string, member: boolean) =>
    setLists((before) => before.map((list) => (list.id === id ? { ...list, member } : list)));

  const set = (list: List, member: boolean) => {
    show(list.id, member);
    setError(undefined);
    const send = member ? addToList : removeFromList;
    send(api, list.id, slug).then(onChanged, (failure: unknown) => {
      show(list.id, !member);
      const what = member ? "add it to" : "take it out of";
      setError(`Could not ${what} ${list.title}: ${reason(failure)}`);
    });
  };

  const create = async (title: string) => {
    const made = await createList(api, title);
    const list = { id: made.id, title: made.title, member: false };
    setLists((before) => [...before, list]);
    cancelled.current = true;
    setNaming(false);
    set(list, true);
  };

  return (
    <>
      {lists.length === 0 && <p className="mc-popover-note">You have no problem sets yet.</p>}
      {lists.map((list) => (
        <label key={list.id} className="mc-popover-list">
          <input
            type="checkbox"
            checked={list.member}
            onChange={(event) => set(list, event.target.checked)}
          />
          <span>{list.title}</span>
        </label>
      ))}
      {naming ? (
        <ListNameForm
          action="Create"
          onSubmit={create}
          onCancel={() => {
            cancelled.current = true;
            setNaming(false);
          }}
        />
      ) : (
        <button
          ref={newList}
          type="button"
          className="mc-popover-new"
          onClick={() => setNaming(true)}
        >
          <Plus aria-hidden="true" />
          New problem set
        </button>
      )}
      {error && (
        <p className="mc-list-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
