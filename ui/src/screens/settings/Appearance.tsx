import { Check } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  useCallback,
  useLayoutEffect,
  useRef,
} from "react";
import { useApi } from "../../api/context";
import { readBlind } from "../../blind";
import { useTextSize } from "../../shell/TextSize";
import { useLoad } from "../../shell/useLoad";
import { PRIMARIES, type Primary, primaryLabel } from "../../theme/primary";
import { useTheme } from "../../theme/ThemeProvider";
import { SYSTEM, type ThemeChoice, themes } from "../../theme/themes";
import { actionOf } from "../../theme/vars";
import { useBlindSwitch, usePrimaryPick, useThemePick } from "./hooks";
import { Row, Section } from "./parts";

/** The editor sizes the page offers; the one in use is added when it is another (the keys set any). */
const CODE_SIZES = [12, 13, 14, 16] as const;

/** `paper-dark` → `Paper dark`, as the quick panel names it; `system` → `System` (B7). */
export function themeLabel(name: string): string {
  const words = name.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Appearance: the theme as a segmented control, the primary colour, the editor's font size, and hidden topics. */
export function Appearance({ focusBlind = false }: { focusBlind?: boolean }) {
  const { choice, pick, error } = useThemePick();
  const { code, set, error: sizeError } = useTextSize();
  const colour = usePrimaryPick();
  const parts: { value: ThemeChoice; label: string }[] = [
    SYSTEM,
    ...themes.map((theme) => theme.name),
  ].map((value) => ({ value, label: themeLabel(value) }));
  const sizes = CODE_SIZES.includes(code as (typeof CODE_SIZES)[number])
    ? CODE_SIZES
    : [...CODE_SIZES, code].sort((a, b) => a - b);
  return (
    <Section id="appearance" title="Appearance">
      <Row
        id="settings-theme"
        title="Theme"
        note="Applies to the whole app, editor included. System follows the desktop."
      >
        <div
          className="mc-settings-segment"
          role="radiogroup"
          aria-labelledby="settings-theme"
          aria-describedby="settings-theme-note"
        >
          {parts.map((part) => (
            <label key={part.value}>
              <input
                type="radio"
                name="theme"
                value={part.value}
                checked={choice === part.value}
                onChange={() => void pick(part.value)}
              />
              <span>{part.label}</span>
            </label>
          ))}
        </div>
      </Row>
      <PrimaryColour primary={colour.primary} pick={colour.pick} />
      <Row id="settings-code-size" title="Editor font size" note="Code and test cases.">
        <select
          className="mc-settings-select"
          aria-labelledby="settings-code-size"
          value={code}
          onChange={(event) => set("code", Number(event.currentTarget.value))}
        >
          {sizes.map((size) => (
            <option key={size} value={size}>
              {size} px
            </option>
          ))}
        </select>
      </Row>
      <HideTopics focus={focusBlind} />
      {(error ?? colour.error ?? sizeError) && (
        <p className="mc-settings-refusal" role="alert">
          The server did not save that: {error ?? colour.error ?? sizeError}
        </p>
      )}
    </Section>
  );
}

/**
 * The five primary colours as round swatches in a radio group: the arrow keys move through it, and
 * each swatch is drawn in the colours of the theme on screen.
 */
function PrimaryColour({
  primary,
  pick,
}: {
  primary: Primary;
  pick: (name: Primary) => Promise<void>;
}) {
  const { theme } = useTheme();
  const group = useRef<HTMLDivElement>(null);
  /* Arrows, Home and End move the choice and the focus together, as a radio group's do. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const at = PRIMARIES.indexOf(primary);
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? PRIMARIES.length - 1
          : step === undefined
            ? undefined
            : (at + step + PRIMARIES.length) % PRIMARIES.length;
    const next = to === undefined ? undefined : PRIMARIES[to];
    if (next === undefined) return;
    event.preventDefault();
    group.current?.querySelector<HTMLInputElement>(`input[value="${next}"]`)?.focus();
    void pick(next);
  };
  return (
    <Row
      id="settings-primary"
      title="Primary colour"
      note={`Buttons, progress and the open tab. ${primaryLabel(primary)} is chosen.`}
    >
      <div
        ref={group}
        onKeyDown={onKeyDown}
        className="mc-settings-swatches"
        role="radiogroup"
        aria-labelledby="settings-primary"
        aria-describedby="settings-primary-note"
      >
        {PRIMARIES.map((name) => {
          const colours = actionOf(theme, name);
          return (
            <label
              key={name}
              className="mc-settings-swatch"
              style={
                {
                  "--swatch-fill": colours.fill,
                  "--swatch-text": colours.text,
                } as CSSProperties
              }
            >
              <input
                type="radio"
                name="primary"
                value={name}
                aria-label={primaryLabel(name)}
                checked={primary === name}
                tabIndex={primary === name ? 0 : -1}
                onChange={() => void pick(name)}
              />
              <span aria-hidden="true">
                <Check size={16} strokeWidth={2.4} />
              </span>
            </label>
          );
        })}
      </div>
    </Row>
  );
}

/** The switch, once the setting is read; until then it is there but cannot be pressed. */
function HideTopics({ focus }: { focus: boolean }) {
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => readBlind(api, signal), [api]);
  const state = useLoad(load);
  if (state.status === "ready") return <HideTopicsSwitch blind={state.data} focus={focus} />;
  return (
    <Row id="settings-blind" title="Hide topics until solved" note={BLIND_NOTE}>
      <input
        type="checkbox"
        role="switch"
        className="mc-settings-switch-input"
        aria-labelledby="settings-blind"
        aria-describedby="settings-blind-note"
        disabled
        checked={false}
        aria-checked={false}
        readOnly
      />
    </Row>
  );
}

const BLIND_NOTE = "A problem you have not solved says nothing of its topic.";

function HideTopicsSwitch({ blind, focus }: { blind: boolean; focus: boolean }) {
  const { on, change, error } = useBlindSwitch(blind);
  const control = useRef<HTMLInputElement>(null);
  // A link led here (Problems says its topics are hidden): the switch comes into view and takes the focus.
  useLayoutEffect(() => {
    if (!focus) return;
    // jsdom lays nothing out, and has no `scrollIntoView`.
    control.current?.scrollIntoView?.({ block: "center" });
    control.current?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <>
      <Row id="settings-blind" title="Hide topics until solved" note={BLIND_NOTE}>
        <input
          ref={control}
          type="checkbox"
          role="switch"
          className="mc-settings-switch-input"
          aria-labelledby="settings-blind"
          aria-describedby="settings-blind-note"
          checked={on}
          aria-checked={on}
          onChange={(event) => void change(event.currentTarget.checked)}
        />
      </Row>
      {error && (
        <p className="mc-settings-refusal" role="alert">
          The server did not save that: {error}
        </p>
      )}
    </>
  );
}
