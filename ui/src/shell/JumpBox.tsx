/*
 * The jump box (M11; docs/design/mvp.md, "The jump box"; docs/architecture/ui.md, "The jump box"):
 * a dialog with one combobox that searches problem names, opened by Ctrl K anywhere (the editor
 * included) and by Search problems in the sidebar or its rail. The problem left half done comes
 * first when it matches, then an exact name, then word starts, at most eight; the arrows move, Enter
 * opens `/problems/<slug>`, and Escape or a press outside closes it and gives the focus back.
 */
import { Search } from "lucide-react";
import {
  createContext,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { PROBLEMS } from "../addresses";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled } from "../blind";
import { type Status, StatusDot } from "../components/StatusDot";
import { DIFFICULTIES } from "../screens/problems/filters";
import { isHalfDone, useLastOpened } from "../screens/problems/lastOpened";
import { cachedProblems, isJumpKey, jumpResults, rememberProblems } from "./jump";
import { listenKeys } from "./shortcuts";
import "./JumpBox.css";

type Problem = Schemas["ProblemSummary"];

interface JumpBoxControl {
  /** Opens the dialog; `from` is what gets the focus back when it closes. */
  readonly open: (from?: HTMLElement) => void;
}

const JumpBoxContext = createContext<JumpBoxControl | null>(null);

export function useJumpBox(): JumpBoxControl {
  const control = useContext(JumpBoxContext);
  if (!control) throw new Error("useJumpBox needs a JumpBoxProvider above it");
  return control;
}

const STATUS: Readonly<Record<Schemas["Status"], Status>> = {
  solved: "done",
  attempted: "progress",
  todo: "todo",
};

/** A problem's path in the list, built from the address constant. */
const problemPath = (slug: string) => `${PROBLEMS}/${encodeURIComponent(slug)}`;

export function JumpBoxProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ readonly from?: HTMLElement } | null>(null);
  const open = useCallback((from?: HTMLElement) => {
    const active =
      from ??
      (document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement
        : undefined);
    setShown((last) => last ?? (active ? { from: active } : {}));
  }, []);
  const close = useCallback(() => setShown(null), []);

  useEffect(
    () =>
      listenKeys(
        (event) => {
          if (event.defaultPrevented || event.repeat || !isJumpKey(event)) return;
          // Before CodeMirror or anything else: the editor does not take this key.
          event.preventDefault();
          event.stopPropagation();
          open();
        },
        { capture: true },
      ),
    [open],
  );

  const control = useMemo(() => ({ open }), [open]);
  return (
    <JumpBoxContext value={control}>
      {children}
      {shown && <JumpDialog opener={shown.from} onClose={close} />}
    </JumpBoxContext>
  );
}

function JumpDialog({ opener, onClose }: { opener?: HTMLElement; onClose: () => void }) {
  const api = useApi();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const listId = `${id}-list`;
  const [query, setQuery] = useState("");
  // Showing what the app already read at once, while the fresh list comes in behind it.
  const [problems, setProblems] = useState<readonly Problem[] | undefined>(() =>
    cachedProblems(api),
  );
  const [failed, setFailed] = useState(false);
  /** The active row, by slug, so a fresh list coming in keeps it where it was. */
  const [active, setActive] = useState<string | undefined>(undefined);
  /** A press that began outside, and has not come in since. */
  const outside = useRef(false);

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!box) return;
    box.showModal();
    input.current?.focus({ preventScroll: true });
    return () => {
      box.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    // A switch of the hidden topics still being saved would otherwise be missed by the read.
    blindSettled(api)
      .then(() => api.client.GET("/api/problems", { signal: controller.signal }))
      .then(unwrap)
      .then(
        (read) => {
          if (controller.signal.aborted) return;
          rememberProblems(api, read);
          setProblems(read);
        },
        () => {
          if (!controller.signal.aborted && cachedProblems(api) === undefined) setFailed(true);
        },
      );
    return () => controller.abort();
  }, [api]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.isComposing) return;
      if (isJumpKey(event)) {
        // Ctrl K again: the box stays, with what was typed selected, and the browser does not
        // take the key.
        event.preventDefault();
        event.stopPropagation();
        input.current?.focus({ preventScroll: true });
        input.current?.select();
      } else if (event.key === "Escape") {
        // Nothing behind gets this Escape, and it works wherever the focus has gone.
        event.preventDefault();
        event.stopPropagation();
        onClose();
      } else if (event.key === "Tab") {
        // One field: the focus stays in it, and never leaves the modal dialog.
        event.preventDefault();
        input.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // The problem left half done, while the server says it is not solved.
  const opened = useLastOpened(api);
  const halfDone = useMemo(
    () => problems?.find((problem) => isHalfDone(opened, problem))?.slug,
    [problems, opened],
  );
  const results = useMemo(
    () => (problems === undefined ? [] : jumpResults(problems, query, halfDone)),
    [problems, query, halfDone],
  );
  const found = results.findIndex((problem) => problem.slug === active);
  const at = results.length === 0 ? -1 : Math.max(found, 0);
  const current = at < 0 ? undefined : results[at];
  const activeId = current ? `${id}-option-${current.slug}` : undefined;

  // The active option stays in view in the results' own box.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new list of results scrolls it too.
  useEffect(() => {
    const box = list.current;
    if (!box || at < 0) return;
    const option = box.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!option) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }, [at, results]);

  const choose = useCallback(
    (problem: Problem) => {
      onClose();
      void navigate(problemPath(problem.slug));
    },
    [navigate, onClose],
  );

  const onInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length === 0 || at < 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive(results[(at + step + results.length) % results.length]?.slug);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (current) choose(current);
    }
  };

  const onBackdrop = (event: MouseEvent) => event.target === event.currentTarget;

  const note = failed
    ? "Could not load problems."
    : problems === undefined
      ? "Loading problems…"
      : "No problems match.";
  const count = results.length === 1 ? "1 problem" : `${results.length} problems`;

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape and the backdrop are the pointer's; the combobox has the keys.
    <dialog
      ref={dialog}
      className="mc-jump"
      aria-label="Search problems"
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
      <div className="mc-jump-field">
        <Search aria-hidden="true" />
        <input
          ref={input}
          className="mc-jump-input"
          type="text"
          role="combobox"
          aria-label="Search problems"
          aria-expanded={results.length > 0}
          aria-haspopup="listbox"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          placeholder="Type a problem name"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(undefined);
          }}
          onKeyDown={onInputKey}
        />
      </div>
      <div
        ref={list}
        id={listId}
        className="mc-jump-list"
        role="listbox"
        aria-label="Problems"
        hidden={results.length === 0}
      >
        {results.map((problem, index) => {
          const [main] = problem.topics;
          return (
            // biome-ignore lint/a11y/useFocusableInteractive: the combobox owns the focus through aria-activedescendant.
            // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox's keys open the active row; a click is the pointer's.
            <div
              key={problem.slug}
              id={`${id}-option-${problem.slug}`}
              className="mc-jump-option"
              role="option"
              aria-selected={index === at}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(problem.slug)}
              onClick={() => choose(problem)}
            >
              <StatusDot status={STATUS[problem.status]} />
              <span className="mc-jump-name" title={problem.title}>
                {problem.title}
              </span>
              <span className="mc-jump-pills">
                <span className={`mc-jump-pill mc-jump-difficulty-${problem.difficulty}`}>
                  {DIFFICULTIES[problem.difficulty]}
                </span>
                {!problem.topics_hidden && main && (
                  <span className="mc-jump-pill mc-jump-topic">{main}</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      {/* Always there, so a screen reader hears it change: the note, or how many match. */}
      <p className={results.length === 0 ? "mc-jump-note" : "mc-sr-only"} role="status">
        {results.length === 0 ? note : count}
      </p>
    </dialog>
  );
}
