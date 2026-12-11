import { Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState, useSyncExternalStore } from "react";
import type { Schemas } from "../../api/client";
import { useApi } from "../../api/context";
import { customCases, type TestCase } from "./customCases";
import { compact } from "./format";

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

/** The user's own cases of a problem: Run tries them after the examples. */
export function CasesEditor({ problem }: { problem: Problem }) {
  const api = useApi();
  const store = customCases(api, problem.slug);
  const { cases, error: loadError } = useSyncExternalStore(store.subscribe, store.snapshot);
  const { params, returns } = problem.signature;
  const blank: Editing = { of: null, input: params.map(() => ""), expected: "" };
  const [form, setForm] = useState<Editing>(blank);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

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
      await store.add({ input, ...expected });
      close();
      // The server has no route to change a case: the new one is added first, so a refusal
      // leaves the old one as it was.
      if (form.of) {
        await store.remove(form.of.id).catch((failure: unknown) => {
          setError(`Saved, but the old case is still there: ${reason(failure)}`);
        });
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
      if (form.of?.id === id) close();
    } catch (failure) {
      setError(`Could not delete it: ${reason(failure)}`);
    }
  };

  const edit = (one: TestCase) => {
    setError(undefined);
    const input = Array.isArray(one.input) ? one.input : [];
    setForm({
      of: one,
      input: params.map((_, i) => JSON.stringify(input[i] ?? null)),
      expected: one.expected == null ? "" : JSON.stringify(one.expected),
    });
  };

  // By id: every load makes new objects.
  const number = ({ id }: TestCase) => (cases?.findIndex((one) => one.id === id) ?? 0) + 1;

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
      {cases && cases.length === 0 && (
        <p className="mc-ws-empty">
          No test case of yours yet. Add one below, or keep a failing case.
        </p>
      )}
      {cases && cases.length > 0 && (
        <ol aria-label="Your test cases">
          {cases.map((one) => (
            <li key={one.id}>
              <code>
                {params
                  .map(
                    ({ name }, i) => `${name} = ${compact((one.input as unknown[] | null)?.[i])}`,
                  )
                  .join(", ")}
                {one.expected == null ? "" : ` → ${compact(one.expected)}`}
              </code>
              <button
                type="button"
                className="mc-button"
                aria-label={`Edit test case ${number(one)}`}
                onClick={() => edit(one)}
              >
                <Pencil aria-hidden="true" />
              </button>
              <button
                type="button"
                className="mc-button"
                aria-label={`Delete test case ${number(one)}`}
                onClick={() => void remove(one.id)}
              >
                <Trash2 aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <form
        aria-label={form.of ? `Edit test case ${number(form.of)}` : "Add a test case"}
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
          Values are written as JSON. Without an expected value, the reference solution gives it.
        </p>
        {error && (
          <p className="mc-ws-error" role="alert">
            {error}
          </p>
        )}
        <div className="mc-case-actions">
          <button type="submit" className="mc-button" disabled={saving}>
            <Plus aria-hidden="true" />
            {form.of ? "Save case" : "Add case"}
          </button>
          {form.of && (
            <button type="button" className="mc-button" onClick={close}>
              Discard changes
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
