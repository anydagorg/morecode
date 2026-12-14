import { findNext, findPrevious, replaceAll, replaceNext } from "@codemirror/search";
import { type EditorView, runScopeHandlers } from "@codemirror/view";
import {
  ArrowDown,
  ArrowUp,
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  type LucideIcon,
  Regex,
  Replace,
  ReplaceAll,
  WholeWord,
  X,
} from "lucide-react";
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  type Change,
  changeQuery,
  closePanel,
  type FindModel,
  goToLine,
  type LineModel,
  type PanelModel,
  previewLine,
  toggleReplace,
} from "./find";
import "./findPanel.css";

function IconButton({
  icon: Icon,
  label,
  keys,
  pressed,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  keys?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="mc-find-button"
      aria-label={label}
      title={keys ? `${label} (${keys})` : label}
      aria-pressed={pressed}
      // Not `disabled`, which would take the focus away from under the keyboard.
      aria-disabled={disabled}
      // The field, or the code, keeps the focus.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (!disabled) onClick();
      }}
    >
      <Icon aria-hidden="true" />
    </button>
  );
}

/** The editor's keys that work in its panels too. Says whether it was one. */
function editorKey(view: EditorView, event: KeyboardEvent): boolean {
  if (!runScopeHandlers(view, event.nativeEvent, "search-panel")) return false;
  event.preventDefault();
  return true;
}

function count({ query, found }: FindModel): string {
  if (query.search === "") return "";
  if (!query.valid) return "Not a pattern";
  const total = found.more ? `${found.total}+` : `${found.total}`;
  if (found.current > 0) return `${found.current} of ${total}`;
  if (found.total === 0) return "No results";
  return found.total === 1 ? "1 result" : `${total} results`;
}

/** The letter of an Alt shortcut. With Option held, a Mac's keys write other characters. */
const letter = ({ key, code }: KeyboardEvent) =>
  (/^[a-z]$/i.test(key) ? key : code.replace(/^Key/, "")).toLowerCase();

function Find({ view, model }: { view: EditorView; model: FindModel }) {
  const { query, found, replacing, field, asked } = model;
  const find = useRef<HTMLInputElement>(null);
  const replace = useRef<HTMLInputElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: each `asked` is a new request.
  useLayoutEffect(() => {
    const input = field === "replace" ? replace.current : find.current;
    input?.focus();
    input?.select();
  }, [field, asked]);

  const nothing = found.total === 0;
  const missing = nothing && query.search !== "";
  const change = (next: Change) => changeQuery(view, next);
  const toggle = {
    c: () => change({ caseSensitive: !query.caseSensitive }),
    r: () => change({ regexp: !query.regexp }),
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing || editorKey(view, event)) return;
    const { altKey, ctrlKey, metaKey, shiftKey, target } = event;
    if (altKey && !ctrlKey && !metaKey && !shiftKey) {
      const pressed = letter(event);
      if (pressed !== "c" && pressed !== "r") return;
      event.preventDefault();
      toggle[pressed]();
      return;
    }
    if (event.key !== "Enter" || !(target instanceof HTMLInputElement)) return;
    event.preventDefault();
    if (target === find.current) (shiftKey ? findPrevious : findNext)(view);
    else if (altKey && (ctrlKey || metaKey)) replaceAll(view);
    else replaceNext(view);
  };

  return (
    <search className="mc-find" aria-label="Find in the code" onKeyDown={onKeyDown}>
      <button
        type="button"
        className="mc-find-button mc-find-toggle"
        aria-label="Replace"
        title={replacing ? "Hide replace" : "Replace (Ctrl+H)"}
        aria-expanded={replacing}
        onClick={() => toggleReplace(view)}
      >
        {replacing ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
      </button>
      <div className="mc-find-rows">
        <div className="mc-find-row">
          <div className="mc-find-field" data-missing={missing || undefined}>
            <input
              ref={find}
              // `openSearchPanel` looks for it.
              {...{ "main-field": "true" }}
              aria-label="Find"
              aria-invalid={missing}
              placeholder="Find"
              value={query.search}
              onChange={(event) => change({ search: event.target.value })}
              spellCheck={false}
              autoComplete="off"
            />
            <IconButton
              icon={CaseSensitive}
              label="Match case"
              keys="Alt+C"
              pressed={query.caseSensitive}
              onClick={toggle.c}
            />
            <IconButton
              icon={WholeWord}
              label="Whole word"
              pressed={query.wholeWord}
              onClick={() => change({ wholeWord: !query.wholeWord })}
            />
            <IconButton
              icon={Regex}
              label="Regular expression"
              keys="Alt+R"
              pressed={query.regexp}
              onClick={toggle.r}
            />
          </div>
          <span className="mc-find-count" role="status" data-missing={missing || undefined}>
            {count(model)}
          </span>
          <IconButton
            icon={ArrowUp}
            label="Previous match"
            keys="Shift+Enter"
            disabled={nothing}
            onClick={() => findPrevious(view)}
          />
          <IconButton
            icon={ArrowDown}
            label="Next match"
            keys="Enter"
            disabled={nothing}
            onClick={() => findNext(view)}
          />
          <IconButton icon={X} label="Close" keys="Escape" onClick={() => closePanel(view)} />
        </div>
        {replacing && (
          <div className="mc-find-row">
            <div className="mc-find-field">
              <input
                ref={replace}
                aria-label="Replace with"
                placeholder="Replace"
                value={query.replace}
                onChange={(event) => change({ replace: event.target.value })}
                spellCheck={false}
                autoComplete="off"
              />
            </div>
            <IconButton
              icon={Replace}
              label="Replace this match"
              keys="Enter"
              disabled={nothing}
              onClick={() => replaceNext(view)}
            />
            <IconButton
              icon={ReplaceAll}
              label="Replace all"
              keys="Ctrl+Alt+Enter"
              disabled={nothing}
              onClick={() => replaceAll(view)}
            />
          </div>
        )}
      </div>
    </search>
  );
}

function Line({ view, model }: { view: EditorView; model: LineModel }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing || editorKey(view, event)) return;
    if (event.key !== "Enter" || event.target !== input.current) return;
    event.preventDefault();
    goToLine(view, text);
  };

  return (
    <search className="mc-find mc-find-line" aria-label="Go to line" onKeyDown={onKeyDown}>
      <div className="mc-find-rows">
        <div className="mc-find-row">
          <div className="mc-find-field">
            <input
              ref={input}
              aria-label="Line"
              placeholder="Line"
              inputMode="numeric"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                previewLine(view, event.target.value);
              }}
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <span className="mc-find-count">Line 1 to {model.lines}</span>
          <IconButton icon={X} label="Close" keys="Escape" onClick={() => closePanel(view)} />
        </div>
      </div>
    </search>
  );
}

/** The panel that is open, drawn in the place the editor keeps for it. */
export function EditorPanel({ view, model }: { view: EditorView; model: PanelModel }) {
  return createPortal(
    model.kind === "find" ? <Find view={view} model={model} /> : <Line view={view} model={model} />,
    model.host,
  );
}
