import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useRef, useState, useSyncExternalStore } from "react";
import type { Schemas } from "../../api/client";
import { useApi } from "../../api/context";
import { customCases, type TestCase } from "./customCases";

type Problem = Schemas["ProblemDetail"];

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Whether JavaScript would round a whole number in `value`. */
const unsafe = (value: unknown): boolean =>
  typeof value === "number"
    ? Number.isInteger(value) && !Number.isSafeInteger(value)
    : typeof value === "object" && value !== null && Object.values(value).some(unsafe);

/** A field's text as the value to send, or why it cannot be. */
export function parseValue(name: string, type: string, text: string): unknown {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(`${name}: write it as JSON, such as 5, "abc" or [1, 2].`);
  }
  if (type.includes("int") && unsafe(value)) {
    throw new Error(`${name}: too large a number for this form; use \`morecode case add\`.`);
  }
  return value;
}

/** What the form edits: a new case, or one that is there. */
interface Editing {
  readonly of: TestCase | null;
  readonly input: readonly string[];
  readonly expected: string;
}

/** The tab that is open: one of the problem's examples, one of the user's cases, or the form. */
type Picked =
  | { readonly kind: "example"; readonly at: number }
  | { readonly kind: "mine"; readonly id: number }
  | { readonly kind: "new" };

const json = (value: unknown) => JSON.stringify(value) ?? "";

/**
 * What Run tries: the problem's examples, which are read, and the user's own cases, which are
 * changed here. A tab for each, a dashed one that adds a case, and under them the case's values.
 */
export function CasesEditor({ problem }: { problem: Problem }) {
  const api = useApi();
  const store = customCases(api, problem.slug);
  const { cases, error: loadError } = useSyncExternalStore(store.subscribe, store.snapshot);
  const { params, returns } = problem.signature;
  const { examples } = problem;
  const blank: Editing = { of: null, input: params.map(() => ""), expected: "" };
  const [form, setForm] = useState<Editing>(blank);
  const [picked, setPicked] = useState<Picked>(
    examples.length > 0 ? { kind: "example", at: 0 } : { kind: "new" },
  );
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  const mine = cases ?? [];
  // A case another client deleted is not open any more: the form is.
  const open: Picked =
    picked.kind === "mine" && !mine.some(({ id }) => id === picked.id) ? { kind: "new" } : picked;

  const editing = (one: TestCase): Editing => {
    const input = Array.isArray(one.input) ? one.input : [];
    return {
      of: one,
      input: params.map((_, i) => json(input[i] ?? null)),
      expected: one.expected == null ? "" : json(one.expected),
    };
  };

  const pick = (next: Picked) => {
    setError(undefined);
    setPicked(next);
    if (next.kind === "mine") {
      const one = mine.find(({ id }) => id === next.id);
      if (one) setForm(editing(one));
    } else {
      setForm(blank);
    }
  };

  const close = () => {
    setForm(blank);
    setError(undefined);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    setSaving(true);
    try {
      // A design problem's calls and results hold the ints of whichever methods they name.
      const typed = (type: string) => (problem.design ? "int" : type);
      const input = params.map(({ name, type }, i) =>
        parseValue(name, typed(type), form.input[i] ?? ""),
      );
      const expected = form.expected.trim()
        ? { expected: parseValue("Expected", typed(returns), form.expected) }
        : {};
      // The case being changed, if it is still there: one deleted elsewhere is not deleted again.
      const replaced = open.kind === "mine" ? form.of : null;
      await store.add({ input, ...expected });
      close();
      // The server has no route to change a case: the new one is added first, so a refusal
      // leaves the old one as it was.
      if (replaced) {
        await store.remove(replaced.id).catch((failure: unknown) => {
          setError(`Saved, but the old case is still there: ${reason(failure)}`);
        });
      }
      // The new one is the last, and it is the one to show.
      const last = store.snapshot().cases?.at(-1);
      if (last) {
        setPicked({ kind: "mine", id: last.id });
        setForm(editing(last));
      }
    } catch (failure) {
      setError(reason(failure));
    }
    setSaving(false);
  };

  const remove = async (id: number) => {
    setError(undefined);
    try {
      await store.remove(id);
      pick(examples.length > 0 ? { kind: "example", at: 0 } : { kind: "new" });
    } catch (failure) {
      setError(`Could not delete it: ${reason(failure)}`);
    }
  };

  // By id: every load makes new objects.
  const number = ({ id }: TestCase) => examples.length + mine.findIndex((one) => one.id === id) + 1;

  const all: { key: string; label: string; yours: boolean; value: Picked }[] = [
    ...examples.map((_, at) => ({
      key: `example-${at}`,
      label: `Case ${at + 1}`,
      yours: false,
      value: { kind: "example", at } as Picked,
    })),
    ...mine.map((one) => ({
      key: `mine-${one.id}`,
      label: `Case ${number(one)}`,
      yours: true,
      value: { kind: "mine", id: one.id } as Picked,
    })),
  ];
  const keyOf = (value: Picked) =>
    value.kind === "example"
      ? `example-${value.at}`
      : value.kind === "mine"
        ? `mine-${value.id}`
        : "new";
  const shownKey = keyOf(open);

  const move = (event: React.KeyboardEvent) => {
    const keys = [...all.map(({ key }) => key), "new"];
    const values = [...all.map(({ value }) => value), { kind: "new" } as Picked];
    const at = keys.indexOf(shownKey);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: keys.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = (to + keys.length) % keys.length;
    const value = values[next];
    if (!value) return;
    pick(value);
    tabs.current?.querySelector<HTMLElement>(`[data-case="${keys[next]}"]`)?.focus();
  };

  const example = open.kind === "example" ? examples[open.at] : undefined;
  const one = open.kind === "mine" ? mine.find(({ id }) => id === open.id) : undefined;

  return (
    <div className="mc-cases">
      {loadError && (
        <p className="mc-ws-error" role="alert">
          Could not load your test cases: {loadError}{" "}
          <button type="button" className="mc-button" onClick={() => void store.load()}>
            Try again
          </button>
        </p>
      )}
      <div
        className="mc-try-tabs"
        role="tablist"
        aria-label="Cases to try"
        ref={tabs}
        onKeyDown={move}
      >
        {all.map(({ key, label, yours, value }) => (
          <button
            key={key}
            type="button"
            role="tab"
            data-case={key}
            id={`mc-try-tab-${key}`}
            aria-selected={shownKey === key}
            aria-controls="mc-try-panel"
            aria-label={yours ? `${label} (yours)` : label}
            title={yours ? "One of your test cases" : undefined}
            tabIndex={shownKey === key ? 0 : -1}
            onClick={() => pick(value)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          role="tab"
          data-case="new"
          id="mc-try-tab-new"
          className="mc-try-add"
          aria-selected={shownKey === "new"}
          aria-controls="mc-try-panel"
          tabIndex={shownKey === "new" ? 0 : -1}
          onClick={() => pick({ kind: "new" })}
        >
          <Plus aria-hidden="true" />
          Add case
        </button>
      </div>
      <div id="mc-try-panel" role="tabpanel" aria-labelledby={`mc-try-tab-${shownKey}`}>
        {example ? (
          <div className="mc-try-values">
            {params.map(({ name, type }, i) => (
              <label key={name}>
                <span>
                  {name} <small>{type}</small>
                </span>
                <input readOnly spellCheck={false} value={json(example.args[i])} />
              </label>
            ))}
            <label>
              <span>Expected</span>
              <input readOnly spellCheck={false} value={json(example.expected)} />
            </label>
            <p className="mc-ws-empty">
              An example of the problem. Add a case of your own to try more.
            </p>
          </div>
        ) : (
          <form
            aria-label={one ? `Edit test case ${number(one)}` : "Add a test case"}
            onSubmit={(event) => void save(event)}
          >
            {params.map(({ name, type }, i) => (
              <label key={name}>
                <span>
                  {name} <small>{type}</small>
                </span>
                <textarea
                  name={name}
                  rows={1}
                  spellCheck={false}
                  value={form.input[i] ?? ""}
                  onChange={(event) => {
                    const input = [...form.input];
                    input[i] = event.target.value;
                    setForm({ ...form, input });
                  }}
                />
              </label>
            ))}
            <label>
              <span>
                Expected <small>may be left empty</small>
              </span>
              <textarea
                name="expected"
                rows={1}
                spellCheck={false}
                value={form.expected}
                onChange={(event) => setForm({ ...form, expected: event.target.value })}
              />
            </label>
            <p className="mc-ws-empty">
              Values are written as JSON. Without an expected value, the reference solution gives
              it.
            </p>
            {error && (
              <p className="mc-ws-error" role="alert">
                {error}
              </p>
            )}
            <div className="mc-case-actions">
              <button type="submit" className="mc-button" disabled={saving}>
                {one ? "Save case" : "Add case"}
              </button>
              {one && (
                <>
                  <button
                    type="button"
                    className="mc-button"
                    onClick={() => pick({ kind: "mine", id: one.id })}
                  >
                    Discard changes
                  </button>
                  <button
                    type="button"
                    className="mc-button"
                    aria-label={`Delete test case ${number(one)}`}
                    onClick={() => void remove(one.id)}
                  >
                    <Trash2 aria-hidden="true" />
                    Delete
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </div>
      {example && error && (
        <p className="mc-ws-error" role="alert">
          {error}
        </p>
      )}
      <p className="mc-try-note">
        Run checks these {examples.length + mine.length} cases. Submit checks all{" "}
        {problem.case_count}.
      </p>
    </div>
  );
}
