import { useTextSize } from "../../shell/TextSize";
import { SYSTEM, type ThemeChoice, themes } from "../../theme/themes";
import { useThemePick } from "./hooks";
import { Row, Section } from "./parts";

/** The editor sizes the page offers; the one in use is added when it is another (the keys set any). */
const CODE_SIZES = [12, 13, 14, 16] as const;

/** `paper-dark` → `Paper dark`; the two themes the app ships are Light and Dark. */
export function themeLabel(name: string): string {
  if (name === "paper") return "Light";
  if (name === "paper-dark") return "Dark";
  const words = name.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Appearance: the theme as a segmented control, and the editor's font size. */
export function Appearance() {
  const { choice, pick, error } = useThemePick();
  const { code, set, error: sizeError } = useTextSize();
  const parts: { value: ThemeChoice; label: string }[] = [
    ...themes.map((theme) => ({ value: theme.name, label: themeLabel(theme.name) })),
    { value: SYSTEM, label: "System" },
  ];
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
      {(error ?? sizeError) && (
        <p className="mc-settings-refusal" role="alert">
          The server did not save that: {error ?? sizeError}
        </p>
      )}
    </Section>
  );
}
