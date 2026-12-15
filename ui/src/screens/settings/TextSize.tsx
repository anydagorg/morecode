import { ALargeSmall } from "lucide-react";
import { flushSync } from "react-dom";
import { useTextSize } from "../../shell/TextSize";
import { ZoomControl } from "../../shell/ZoomControl";
import { APP, CODE, DEFAULT_SIZES } from "../../theme/sizes";
import "./TextSize.css";

/** Runs `change`, which moves the page, and scrolls so that `element` stays under the pointer. */
function inPlace(element: Element, change: () => void): void {
  const before = element.getBoundingClientRect().top;
  flushSync(change);
  const scroller = element.closest(".mc-settings");
  if (scroller) scroller.scrollTop += element.getBoundingClientRect().top - before;
}

/** The app's text and the code, each at its own size. A change applies at once and is saved. */
export function TextSize() {
  const { app, code, set, error } = useTextSize();
  const standard = app === DEFAULT_SIZES.app && code === DEFAULT_SIZES.code;
  return (
    <section className="mc-settings-section" aria-labelledby="settings-text">
      <h2 id="settings-text" tabIndex={-1}>
        <ALargeSmall className="lucide" aria-hidden="true" />
        Text size
      </h2>
      <div className="mc-settings-form">
        <fieldset className="mc-settings-field mc-settings-steps">
          <legend className="mc-settings-sr">App text</legend>
          <strong aria-hidden="true">App text</strong>
          <span>
            {APP.map((size) => (
              <button
                key={size}
                type="button"
                className="mc-button"
                aria-pressed={size === app}
                onClick={({ currentTarget }) => inPlace(currentTarget, () => set("app", size))}
              >
                {size}%
              </button>
            ))}
          </span>
          <p className="mc-settings-hint">
            Menus, problems, the wiki and results. <kbd>Ctrl</kbd> <kbd>+</kbd> and <kbd>Ctrl</kbd>{" "}
            <kbd>−</kbd> change it too, with the pointer anywhere but over the code editor.
          </p>
        </fieldset>

        <div className="mc-settings-field">
          <label htmlFor="settings-code">Code</label>
          <input
            id="settings-code"
            type="range"
            min={CODE.min}
            max={CODE.max}
            step={1}
            value={code}
            onChange={(event) => set("code", Number(event.currentTarget.value))}
          />
          <ZoomControl />
          <p className="mc-settings-hint">
            The code editor alone. With the pointer over it, <kbd>Ctrl</kbd> <kbd>+</kbd> and{" "}
            <kbd>Ctrl</kbd> <kbd>−</kbd> change it too.
          </p>
        </div>

        <div className="mc-settings-preview">
          <div>
            <span>App text</span>
            <p>Pick two different positions whose values add up to the target.</p>
          </div>
          <div>
            <span>Code</span>
            <pre style={{ fontSize: code }}>{"if wanted in seen:\n    return [i, j]"}</pre>
          </div>
        </div>

        <div className="mc-settings-actions">
          <button
            type="button"
            className="mc-button"
            disabled={standard}
            onClick={({ currentTarget }) =>
              inPlace(currentTarget, () => {
                set("app", DEFAULT_SIZES.app);
                set("code", DEFAULT_SIZES.code);
              })
            }
          >
            Back to the default sizes
          </button>
        </div>
        {error && (
          <p className="mc-settings-refusal" role="alert">
            The server did not save that: {error}
          </p>
        )}
      </div>
    </section>
  );
}
