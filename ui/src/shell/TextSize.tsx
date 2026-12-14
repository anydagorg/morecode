/*
 * The size of the code and of the app's text: what changes them from anywhere, and saves them.
 * Ctrl or Cmd with +, − and 0 or with the wheel, which is also what a pinch on a touchpad sends,
 * changes what the pointer is over: the code over `[data-zoom="code"]`, and the app's text anywhere
 * else. The browser's own zoom, which would enlarge both, is not reached.
 */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useApi } from "../api/context";
import { type Sizes, type Step, stepped } from "../theme/sizes";
import { useTheme } from "../theme/ThemeProvider";
import { openModal } from "./shortcuts";
import { SizeSaver } from "./sizeSaver";
import "./TextSize.css";

export interface TextSizeControl extends Sizes {
  readonly set: (which: keyof Sizes, size: number) => void;
  readonly step: (which: keyof Sizes, step: Step) => void;
  /** Why the server did not keep the last size. */
  readonly error: string | null;
}

const TextSizeContext = createContext<TextSizeControl | null>(null);

export function useTextSize(): TextSizeControl {
  const control = useContext(TextSizeContext);
  if (!control) throw new Error("useTextSize needs a TextSizeProvider above it");
  return control;
}

const CODE_AREA = '[data-zoom="code"]';
/** How long the note with the new size stays. */
const NOTE = 1100;
/** How far the wheel turns for one step: less than a notch, and some of a pinch. */
const NOTCH = 50;
/** A wheel still for this long starts a new turn. */
const TURN = 400;

/** The step a key asks for. By its place for 0, which some keyboards write only with Shift. */
function stepOf({ key, code }: KeyboardEvent): Step | undefined {
  if (key === "+" || key === "=") return 1;
  if (key === "-" || (key === "_" && code === "Minus")) return -1;
  if (key === "0" || code === "Digit0" || code === "Numpad0") return 0;
  return undefined;
}

interface Note {
  readonly text: string;
  readonly left: number;
  readonly top: number;
}

/** Over the middle of `area`, or of the window. */
function noteAt(text: string, area: Element | null | undefined): Note {
  const box = area?.getBoundingClientRect();
  return {
    text,
    left: box ? box.left + box.width / 2 : window.innerWidth / 2,
    top: box ? box.top + box.height / 2 : window.innerHeight / 2,
  };
}

export function TextSizeProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const { sizes, setSizes } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const saver = useMemo(() => new SizeSaver(api, setError), [api]);

  // Several steps may come before the next draw: each starts from the one before it.
  const latest = useRef(sizes);
  latest.current = sizes;

  const set = useCallback(
    (which: keyof Sizes, size: number) => {
      if (latest.current[which] === size) return;
      latest.current = { ...latest.current, [which]: size };
      setSizes(latest.current);
      saver.change({ [which]: size });
    },
    [saver, setSizes],
  );
  const step = useCallback(
    (which: keyof Sizes, by: Step) => set(which, stepped(latest.current, which, by)),
    [set],
  );

  useEffect(() => {
    const onPageHide = () => void saver.flush(true);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      void saver.flush();
    };
  }, [saver]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), NOTE);
    return () => clearTimeout(timer);
  }, [note]);

  useEffect(() => {
    let under: Element | null = null;
    const turn = { by: 0, at: 0, area: null as Element | null };

    const zoom = (target: Element | null, by: Step) => {
      const area = target?.closest(CODE_AREA);
      const which = area ? "code" : "app";
      step(which, by);
      const size = latest.current[which];
      setNote(noteAt(area ? `Code ${size} px` : `App text ${size}%`, area));
    };

    const onOver = ({ target }: PointerEvent) => {
      under = target instanceof Element ? target : null;
    };
    const onOut = ({ relatedTarget }: PointerEvent) => {
      if (!relatedTarget) under = null;
    };
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const by = stepOf(event);
      if (by === undefined) return;
      event.preventDefault();
      // Without a pointer in the window, the focus says what is meant. So it does when what the
      // pointer was left over is behind a dialog.
      const modal = openModal();
      const reached = under?.isConnected && (!modal || modal.contains(under));
      zoom(reached ? under : document.activeElement, by);
    };
    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      const target = event.target instanceof Element ? event.target : null;
      const area = target?.closest(CODE_AREA) ?? null;
      if (event.timeStamp - turn.at > TURN || area !== turn.area) turn.by = 0;
      turn.at = event.timeStamp;
      turn.area = area;
      // Firefox may count lines rather than pixels.
      turn.by += event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 30 : 1);
      if (Math.abs(turn.by) < NOTCH) return;
      zoom(target, turn.by < 0 ? 1 : -1);
      turn.by = 0;
    };

    window.addEventListener("pointerover", onOver, true);
    window.addEventListener("pointerout", onOut, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("wheel", onWheel, { capture: true, passive: false });
    return () => {
      window.removeEventListener("pointerover", onOver, true);
      window.removeEventListener("pointerout", onOut, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("wheel", onWheel, true);
    };
  }, [step]);

  const control = useMemo(() => ({ ...sizes, set, step, error }), [sizes, set, step, error]);
  return (
    <TextSizeContext value={control}>
      {children}
      {note &&
        // Over an open dialog, which nothing outside it can be drawn above.
        createPortal(
          <p className="mc-zoom-note" role="status" style={{ left: note.left, top: note.top }}>
            {note.text}
          </p>,
          openModal() ?? document.body,
        )}
    </TextSizeContext>
  );
}
