/*
 * The jump box (M11, B9; docs/design/mvp.md, "The jump box"; docs/architecture/ui.md, "The jump
 * box"): a dialog with one combobox that searches names, opened by Ctrl K anywhere (the editor
 * included) and by Search in the sidebar or its rail. Lessons and their parts come first, under a
 * Lessons heading, then the problems under Problems, the one left half done first among them when
 * it matches, then an exact name, then word starts. The arrows move through both as one list, Enter
 * opens the lesson, the lesson at that part or `/problems/<slug>`, and Escape or a press outside
 * closes it and gives the focus back.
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
import { ALGORITHMS, PROBLEMS, type SubjectId } from "../addresses";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { blindSettled } from "../blind";
import { type Status, StatusDot } from "../components/StatusDot";
import { readPath } from "../screens/learn/path";
import { DIFFICULTIES } from "../screens/problems/filters";
import { isHalfDone, useLastOpened } from "../screens/problems/lastOpened";
import {
  cachedProblems,
  cachedSections,
  cachedTopics,
  isJumpKey,
  jumpLessons,
  jumpPractice,
  jumpResults,
  jumpSectionLessons,
  type LessonHit,
  type PracticeHit,
  rememberProblems,
  rememberSections,
  rememberTopics,
  type SectionsRead,
} from "./jump";
import { listenKeys } from "./shortcuts";
import { useSubjects } from "./subjects";
import "./JumpBox.css";

type Problem = Schemas["ProblemSummary"];
type Topic = Schemas["PathItem"];

/** A row of the list: a lesson or one of its parts, or a problem. */
type Row =
  | { readonly key: string; readonly kind: "lesson" | "part"; readonly hit: LessonHit }
  | { readonly key: string; readonly kind: "practice"; readonly hit: PracticeHit }
  | { readonly key: string; readonly kind: "problem"; readonly problem: Problem };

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

/**
 * What a lesson row says beside its name: its read time; a part says whose it is. With sections
 * (S15) each says its section too: "System design · lesson · 12 min", "Caching · System design ·
 * part".
 */
const aside = (hit: LessonHit) => {
  if (hit.section !== undefined) {
    if (hit.kind === "part") return `${hit.topic} · ${hit.section} · part`;
    return `${hit.section} · lesson${hit.minutes > 0 ? ` · ${hit.minutes} min` : ""}`;
  }
  return hit.kind === "part"
    ? `${hit.topic} · part`
    : hit.minutes > 0
      ? `Lesson · ${hit.minutes} min`
      : "Lesson";
};

/** Reads what the other sections give (S15): their paths, the decks and the quizzes. */
async function readSections(
  api: ReturnType<typeof useApi>,
  subjects: readonly { readonly id: SubjectId; readonly name: string }[],
  signal: AbortSignal,
): Promise<SectionsRead> {
  const others = subjects.filter((subject) => subject.id !== ALGORITHMS);
  const [paths, decks, quizzes] = await Promise.all([
    Promise.all(
      others.map(async (subject) => ({
        subject: subject.id,
        name: subject.name,
        topics: (await readPath(api, signal, subject.id)).topics,
      })),
    ),
    api.client.GET("/api/decks", { signal }).then(unwrap),
    api.client.GET("/api/quizzes", { signal }).then(unwrap),
  ]);
  return { paths, decks, quizzes };
}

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
  // The lessons come from the path, which the sidebar and Learn read too; with no path read, there
  // are only problems.
  const [topics, setTopics] = useState<readonly Topic[] | undefined>(() => cachedTopics(api));
  const [failed, setFailed] = useState(false);
  // With more than one subject (S15): the other sections' lessons, and the decks and quizzes.
  const subjects = useSubjects();
  const sectioned = subjects.length > 1;
  const [sections, setSections] = useState<SectionsRead | undefined>(() => cachedSections(api));
  /** The active row, by its key, so a fresh list coming in keeps it where it was. */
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
    // Behind the problems: a path that cannot be read leaves the lessons out, and nothing else.
    readPath(api, controller.signal).then(
      (read) => {
        if (controller.signal.aborted) return;
        rememberTopics(api, read.topics);
        setTopics(read.topics);
      },
      () => {},
    );
    return () => controller.abort();
  }, [api]);

  useEffect(() => {
    if (!sectioned) return;
    const controller = new AbortController();
    // Behind the rest: a section that cannot be read leaves its rows out, and nothing else.
    readSections(api, subjects, controller.signal).then(
      (read) => {
        if (controller.signal.aborted) return;
        rememberSections(api, read);
        setSections(read);
      },
      () => {},
    );
    return () => controller.abort();
  }, [api, sectioned, subjects]);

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

  const sectionOf = useCallback(
    (subject: SubjectId) => subjects.find((one) => one.id === subject)?.name ?? subject,
    [subjects],
  );
  const lessons = useMemo(() => {
    if (!sectioned) return topics === undefined ? [] : jumpLessons(topics, query);
    const algorithms = {
      subject: ALGORITHMS,
      name: sectionOf(ALGORITHMS),
      topics: topics ?? [],
    };
    return jumpSectionLessons([algorithms, ...(sections?.paths ?? [])], query);
  }, [sectioned, topics, sections, query, sectionOf]);
  const practice = useMemo(
    () =>
      sectioned && sections ? jumpPractice(sections.decks, sections.quizzes, query, sectionOf) : [],
    [sectioned, sections, query, sectionOf],
  );
  // The problem left half done, while the server says it is not solved.
  const opened = useLastOpened(api);
  const halfDone = useMemo(
    () => problems?.find((problem) => isHalfDone(opened, problem))?.slug,
    [problems, opened],
  );
  const shown = useMemo(
    () => (problems === undefined ? [] : jumpResults(problems, query, halfDone)),
    [problems, query, halfDone],
  );
  // One list for the keys: the lessons, the decks and quizzes, then the problems.
  const results = useMemo<readonly Row[]>(
    () => [
      ...lessons.map((hit): Row => ({ key: hit.key, kind: hit.kind, hit })),
      ...practice.map((hit): Row => ({ key: hit.key, kind: "practice", hit })),
      ...shown.map(
        (problem): Row => ({ key: `problem:${problem.slug}`, kind: "problem", problem }),
      ),
    ],
    [lessons, practice, shown],
  );
  const found = results.findIndex((row) => row.key === active);
  const at = results.length === 0 ? -1 : Math.max(found, 0);
  const current = at < 0 ? undefined : results[at];
  const activeId = at < 0 ? undefined : `${id}-option-${at}`;

  // The active option stays in view in the results' own box.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new list of results scrolls it too.
  useEffect(() => {
    const box = list.current;
    if (!box || at < 0) return;
    const option = box.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!option) return;
    // The first row has the first heading above it, which stays in view with it.
    if (at === 0) {
      box.scrollTop = 0;
      return;
    }
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }, [at, results]);

  const choose = useCallback(
    (row: Row) => {
      onClose();
      void navigate(row.kind === "problem" ? problemPath(row.problem.slug) : row.hit.to);
    },
    [navigate, onClose],
  );

  const onInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length === 0 || at < 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive(results[(at + step + results.length) % results.length]?.key);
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
      : "Nothing matches.";
  const count = results.length === 1 ? "1 result" : `${results.length} results`;

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape and the backdrop are the pointer's; the combobox has the keys.
    <dialog
      ref={dialog}
      className="mc-jump"
      aria-label="Search"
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
          aria-label="Search"
          aria-expanded={results.length > 0}
          aria-haspopup="listbox"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          placeholder={
            sectioned
              ? "Type a lesson, deck, quiz or problem name"
              : "Type a lesson or problem name"
          }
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
        aria-label={sectioned ? "Lessons, cards, quizzes and problems" : "Lessons and problems"}
        hidden={results.length === 0}
      >
        {[
          { id: "lessons", name: "Lessons", rows: results.slice(0, lessons.length), from: 0 },
          {
            id: "practice",
            name: "Cards & quizzes",
            rows: results.slice(lessons.length, lessons.length + practice.length),
            from: lessons.length,
          },
          {
            id: "problems",
            name: "Problems",
            rows: results.slice(lessons.length + practice.length),
            from: lessons.length + practice.length,
          },
        ].map(
          (group) =>
            group.rows.length > 0 && (
              // biome-ignore lint/a11y/useSemanticElements: a fieldset is a form's; this names a run of options.
              <div
                key={group.id}
                role="group"
                className="mc-jump-group"
                aria-labelledby={`${id}-${group.id}`}
              >
                <div id={`${id}-${group.id}`} className="mc-jump-heading">
                  {group.name}
                </div>
                {group.rows.map((row, offset) => {
                  const index = group.from + offset;
                  return (
                    // biome-ignore lint/a11y/useFocusableInteractive: the combobox owns the focus through aria-activedescendant.
                    // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox's keys open the active row; a click is the pointer's.
                    <div
                      key={row.key}
                      id={`${id}-option-${index}`}
                      className="mc-jump-option"
                      role="option"
                      aria-selected={index === at}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActive(row.key)}
                      onClick={() => choose(row)}
                    >
                      {row.kind === "problem" ? (
                        <ProblemRow problem={row.problem} />
                      ) : row.kind === "practice" ? (
                        <PracticeRow hit={row.hit} />
                      ) : (
                        <LessonRow hit={row.hit} />
                      )}
                    </div>
                  );
                })}
              </div>
            ),
        )}
      </div>
      {/* Always there, so a screen reader hears it change: the note, or how many match. */}
      <p className={results.length === 0 ? "mc-jump-note" : "mc-sr-only"} role="status">
        {results.length === 0 ? note : count}
      </p>
    </dialog>
  );
}

function ProblemRow({ problem }: { problem: Problem }) {
  const [main] = problem.topics;
  return (
    <>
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
    </>
  );
}

function LessonRow({ hit }: { hit: LessonHit }) {
  return (
    <>
      <StatusDot status={hit.status} />
      <span className="mc-jump-name" title={hit.title}>
        {hit.title}
      </span>
      <span className="mc-jump-aside" title={aside(hit)}>
        {aside(hit)}
      </span>
    </>
  );
}

function PracticeRow({ hit }: { hit: PracticeHit }) {
  const words = `${hit.section} · ${hit.detail}`;
  return (
    <>
      <StatusDot status={hit.status} />
      <span className="mc-jump-name" title={hit.title}>
        {hit.title}
      </span>
      <span className="mc-jump-aside" title={words}>
        {words}
      </span>
    </>
  );
}
