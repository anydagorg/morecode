/*
 * A visual in a wiki page: an animation to step through, beside its code when it has some, or a
 * still drawing
 * (`docs/architecture/content.md`, "Visuals"). It is the pack's data and runs nothing. What cannot
 * be drawn says why in its place, and the page around it stays.
 */
import { ImageOff } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
} from "react";
import type { Schemas } from "../../../api/client";
import { ErrorBoundary } from "../../../shell/ErrorBoundary";
import { highlight } from "./highlight";
import { Facts, PictureView } from "./Picture";
import {
  advance,
  advancePlain,
  PLAIN_START,
  type PlainAction,
  type PlainState,
  type PlayerAction,
  type PlayerState,
  readMs,
  START,
  STEP_MS,
} from "./player";
import { isStill, stage, watch } from "./stage";
import "./visual.css";
import { pictureWords } from "./words";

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
  if (!("steps" in of.visual)) return <Still label={label} of={of.visual} />;
  const { code, steps } = of.visual;
  return code == null ? (
    <PlainPlayer label={label} steps={steps} />
  ) : (
    <CodePlayer label={label} code={code} steps={steps} />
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

/** A caption: text with `code` between backticks, and **strong** outside them. */
function Caption({ text }: { text: string }) {
  return text.split("`").map((part, i) =>
    i % 2 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one text keep their places.
      <code key={i}>{part}</code>
    ) : (
      part.split("**").map((words, n) =>
        // biome-ignore lint/suspicious/noArrayIndexKey: as its part.
        n % 2 ? <b key={`${i} ${n}`}>{words}</b> : words,
      )
    ),
  );
}

/**
 * The least a column takes of the row. Three always fit side by side on a wide page, so that they can
 * be compared. Of two, a scene and a window on cells with nothing in them keep more room than a tree
 * or a table, as they are wider than they are high.
 */
function columnRoom({ columns }: Schemas["VisualStill"]): number {
  if (columns.length > 2) return 190;
  const wide = columns.every(({ pictures }) =>
    pictures.every(
      (one) => one.kind === "scene" || (one.kind === "array" && one.cells.every((c) => c === "")),
    ),
  );
  return wide ? 280 : 240;
}

function Still({ label, of }: { label: string; of: Schemas["VisualStill"] }) {
  return (
    <figure className="mc-still" aria-label={label}>
      <div
        className="mc-still-columns"
        style={{ "--room": `${columnRoom(of)}px` } as CSSProperties}
      >
        {of.columns.map(({ title, pictures, note }, c) => {
          const words = pictures.map(pictureWords).filter(Boolean).join("; ");
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: a drawing's columns never move.
            <div key={c}>
              {title && <p className="mc-still-title">{title}</p>}
              {pictures.map((picture, p) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: as its columns.
                <PictureView key={p} picture={picture} all={pictures} />
              ))}
              {words && <p className="mc-sr-only">{words}</p>}
              {note && (
                <p className="mc-still-note">
                  <Caption text={note} />
                </p>
              )}
            </div>
          );
        })}
      </div>
      <figcaption>
        <Caption text={of.caption} />
      </figcaption>
    </figure>
  );
}

type Steps = Schemas["VisualStep"][];

/** The arrow keys step a player, but for those `isOwn` says its target uses itself. */
function arrowKeys(
  dispatch: (action: PlayerAction) => void,
  isOwn: (target: EventTarget) => boolean = () => false,
) {
  return (event: KeyboardEvent) => {
    const { key, target } = event;
    if (key !== "ArrowLeft" && key !== "ArrowRight") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // The slider moves by its own keys.
    if (target instanceof HTMLInputElement || isOwn(target)) return;
    event.preventDefault();
    dispatch({ type: key === "ArrowRight" ? "next" : "back" });
  };
}

/** The step's caption. `quiet` when nobody asked for it, so that a reader is not talked over. */
function Say({ steps, at, quiet = false }: { steps: Steps; at: number; quiet?: boolean }) {
  return (
    <div className="mc-player-say">
      <p aria-live={quiet ? "off" : "polite"}>
        <Caption text={steps[at]?.say ?? ""} />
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
  );
}

function Bar({
  steps: { length },
  state: { at, playing },
  dispatch,
}: {
  steps: Steps;
  state: PlayerState;
  dispatch: (action: PlayerAction) => void;
}) {
  const last = length - 1;
  return (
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
        aria-valuetext={`Step ${at + 1} of ${length}`}
        onChange={(event) => dispatch({ type: "go", to: Number(event.target.value) })}
      />
      <span className="mc-player-count" data-widest={`Step ${length} of ${length}`}>
        Step {at + 1} of {length}
      </span>
    </div>
  );
}

/** Everything the animation says, for a reader that does not see it move. */
function AllSteps({ steps }: { steps: Steps }) {
  return (
    <ol className="mc-sr-only" aria-label="All steps">
      {steps.map((one, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a step is its place.
        <li key={i}>
          <Caption text={one.say} />
        </li>
      ))}
    </ol>
  );
}

/** Plays once by itself when `box` is in view, in turn with the others of the page (stage.ts). */
function useStage(
  box: RefObject<HTMLElement | null>,
  { playing, turn }: PlainState,
  dispatch: (action: PlainAction) => void,
) {
  const place = useRef<ReturnType<typeof stage.join> | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element || isStill()) return;
    const toggle = () => dispatch({ type: "play" });
    const joined = stage.join({ start: toggle, pause: toggle });
    place.current = joined;
    const stop = watch(element, joined.seen);
    return () => {
      stop();
      joined.leave();
      place.current = null;
    };
  }, [box, dispatch]);
  // `turn` is in the list, as a step taken by hand counts too, though nothing plays then.
  useEffect(() => {
    if (playing) place.current?.take();
    else if (turn > 0) place.current?.done();
  }, [playing, turn]);
}

/** An animation of a system: what moves in a step comes first, then the time to read its caption. */
function PlainPlayer({ label, steps }: { label: string; steps: Steps }) {
  const [state, dispatch] = useReducer(
    (state: PlainState, action: PlainAction) => advancePlain(state, action, steps.length),
    PLAIN_START,
  );
  const { at, playing, turn } = state;
  const step = steps[at];
  if (!step) throw new Error("it has no steps");
  const { picture, say } = step;
  const moves =
    (picture.kind === "scene" && picture.moves.length > 0) ||
    (picture.kind === "ring" && picture.keys.some(({ to }) => to != null));
  const moving = !state.arrived && moves && !isStill();
  // `turn` is in the list, as it starts the clock again for each step.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => {
    if (!playing || moving) return;
    const clock = setTimeout(() => dispatch({ type: "tick" }), readMs(say));
    return () => clearTimeout(clock);
  }, [playing, moving, turn, say]);
  const box = useRef<HTMLDivElement>(null);
  useStage(box, state, dispatch);
  const onArrived = useCallback(() => dispatch({ type: "arrive" }), []);
  return (
    <figure
      className="mc-player mc-player-plain"
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: so that the arrow keys step it.
      tabIndex={0}
      onKeyDown={arrowKeys(dispatch)}
    >
      <div ref={box} className="mc-player-picture">
        <PictureView
          // Each step has its own clock.
          key={moving ? turn : "still"}
          picture={picture}
          all={steps.map((one) => one.picture)}
          motion={moving ? { before: steps[at - 1]?.picture, onArrived } : undefined}
        />
      </div>
      <Say steps={steps} at={at} quiet={playing} />
      <Bar steps={steps} state={state} dispatch={dispatch} />
      <AllSteps steps={steps} />
    </figure>
  );
}

function CodePlayer({ label, code, steps }: { label: string; code: string; steps: Steps }) {
  const [state, dispatch] = useReducer(
    (state: PlayerState, action: PlayerAction) => advance(state, action, steps.length),
    START,
  );
  const { at, playing } = state;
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
  // Code that is too wide scrolls by the arrow keys.
  const onKeyDown = arrowKeys(dispatch, (target) => {
    const box = codeBox.current;
    return box !== null && target === box && box.scrollWidth > box.clientWidth;
  });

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
      <Say steps={steps} at={at} />
      <Bar steps={steps} state={state} dispatch={dispatch} />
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
      <AllSteps steps={steps} />
    </figure>
  );
}
