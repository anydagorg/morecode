/*
 * A visual in a wiki page: an animation to step through beside its code, or a still drawing
 * (`docs/architecture/content.md`, "Visuals"). It is the pack's data and runs nothing. What cannot
 * be drawn says why in its place, and the page around it stays.
 */
import { ImageOff } from "lucide-react";
import { type KeyboardEvent, useEffect, useLayoutEffect, useReducer, useRef } from "react";
import type { Schemas } from "../../../api/client";
import { ErrorBoundary } from "../../../shell/ErrorBoundary";
import { highlight } from "./highlight";
import { Facts, PictureView } from "./Picture";
import { advance, type PlayerAction, type PlayerState, START, STEP_MS } from "./player";
import "./visual.css";

/** `label` is what the page says it shows. */
export function Visual({ label, of }: { label: string; of: Schemas["PageVisual"] }) {
  return (
    <div className="mc-visual">
      <ErrorBoundary fallback={() => <Broken label={label} reason="its data is not a drawing" />}>
        <Shown label={label} of={of} />
      </ErrorBoundary>
    </div>
  );
}

function Shown({ label, of }: { label: string; of: Schemas["PageVisual"] }) {
  if (!of.visual) return <Broken label={label} reason={of.error ?? "there is nothing to draw"} />;
  return "steps" in of.visual ? (
    <Player label={label} of={of.visual} />
  ) : (
    <Still label={label} of={of.visual} />
  );
}

function Broken({ label, reason }: { label: string; reason: string }) {
  return (
    <figure className="mc-visual-broken">
      <ImageOff aria-hidden="true" />
      <p>
        <b>{label || "A visual"}</b> cannot be shown: <Caption text={reason} />
      </p>
    </figure>
  );
}

/** A caption: text with `code` between backticks. */
function Caption({ text }: { text: string }) {
  return text.split("`").map((part, i) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one text keep their places.
    i % 2 ? <code key={i}>{part}</code> : part,
  );
}

function Still({ label, of }: { label: string; of: Schemas["VisualStill"] }) {
  return (
    <figure className="mc-still" aria-label={label}>
      <div className="mc-still-columns">
        {of.columns.map(({ title, pictures }, c) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a drawing's columns never move.
          <div key={c}>
            {title && <p className="mc-still-title">{title}</p>}
            {pictures.map((picture, p) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: as its columns.
              <PictureView key={p} picture={picture} all={pictures} />
            ))}
          </div>
        ))}
      </div>
      <figcaption>
        <Caption text={of.caption} />
      </figcaption>
    </figure>
  );
}

function Player({ label, of }: { label: string; of: Schemas["VisualPlayer"] }) {
  const { code, steps } = of;
  const last = steps.length - 1;
  const [{ at, playing }, dispatch] = useReducer(
    (state: PlayerState, action: PlayerAction) => advance(state, action, steps.length),
    START,
  );
  // `at` is in the list, as it starts the clock again for each step.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => {
    if (!playing) return;
    const clock = setTimeout(() => dispatch({ type: "tick" }), STEP_MS);
    return () => clearTimeout(clock);
  }, [playing, at]);

  const codeBox = useRef<HTMLDivElement>(null);
  // Under the picture the code shows a few lines: those of the step, as near its middle as it goes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the marked lines change with the step.
  useLayoutEffect(() => {
    const box = codeBox.current;
    const marked = box?.querySelectorAll("[data-mark]");
    const first = marked?.[0]?.getBoundingClientRect();
    const end = marked?.[marked.length - 1]?.getBoundingClientRect();
    if (!box || !first || !end) return;
    const { top } = box.getBoundingClientRect();
    const spare = Math.max(0, box.clientHeight - (end.bottom - first.top));
    box.scrollTop += first.top - top - spare / 2;
  }, [at]);
  const onKeyDown = (event: KeyboardEvent) => {
    const { key, target } = event;
    if (key !== "ArrowLeft" && key !== "ArrowRight") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // The slider moves by its own keys, and code that is too wide scrolls by them.
    const box = codeBox.current;
    if (target instanceof HTMLInputElement) return;
    if (box && target === box && box.scrollWidth > box.clientWidth) return;
    event.preventDefault();
    dispatch({ type: key === "ArrowRight" ? "next" : "back" });
  };

  const step = steps[at];
  if (!step) throw new Error("it has no steps");
  return (
    <figure
      className="mc-player"
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: so that the arrow keys step it.
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <div className="mc-player-picture">
        <PictureView picture={step.picture} all={steps.map((one) => one.picture)} />
        {/* The facts of every step keep their room too, as the captions below do. */}
        <div className="mc-player-facts">
          <Facts facts={step.facts} />
          {steps.map((one, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a step is its place.
            <div key={i} className="mc-player-room">
              <Facts facts={one.facts} />
            </div>
          ))}
        </div>
      </div>
      <div className="mc-player-say">
        <p aria-live="polite">
          <Caption text={step.say} />
        </p>
        {/* Every caption keeps its room, so that the buttons stay under the pointer. The one that
            wraps onto the most lines depends on the width, and need not be the longest. */}
        {steps.map((one, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a step is its place.
          <p key={i} className="mc-player-room" aria-hidden="true">
            <Caption text={one.say} />
          </p>
        ))}
      </div>
      <div className="mc-player-bar">
        <button
          type="button"
          className="mc-button mc-player-play"
          onClick={() => dispatch({ type: "play" })}
        >
          {playing ? "Pause" : at === last ? "Again" : "Play"}
        </button>
        {/* Off, not disabled: a disabled button would lose the focus, and the arrow keys with it. */}
        <button
          type="button"
          className="mc-button"
          aria-disabled={at === 0}
          onClick={() => dispatch({ type: "back" })}
        >
          Back
        </button>
        <button
          type="button"
          className="mc-button"
          aria-disabled={at === last}
          onClick={() => dispatch({ type: "next" })}
        >
          Next
        </button>
        <input
          type="range"
          min={0}
          max={last}
          value={at}
          aria-label="Step"
          aria-valuetext={`Step ${at + 1} of ${steps.length}`}
          onChange={(event) => dispatch({ type: "go", to: Number(event.target.value) })}
        />
        <span className="mc-player-count" data-widest={`Step ${steps.length} of ${steps.length}`}>
          Step {at + 1} of {steps.length}
        </span>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a <section> would be one more landmark. */}
      <div
        ref={codeBox}
        className="mc-player-code"
        role="group"
        aria-label="Code"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls where it is too wide.
        tabIndex={0}
      >
        <pre>
          {code.split("\n").map((line, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a line has no identity but its place.
            <code key={i} data-mark={step.lines.includes(i + 1) ? "now" : undefined}>
              {highlight(line)}
              {"\n"}
            </code>
          ))}
        </pre>
      </div>
      {/* Everything the animation says, for a reader that does not see it move. */}
      <ol className="mc-sr-only" aria-label="All steps">
        {steps.map((one, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a step is its place.
          <li key={i}>
            <Caption text={one.say} />
          </li>
        ))}
      </ol>
    </figure>
  );
}
