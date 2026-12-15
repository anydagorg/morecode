import type { CSSProperties } from "react";
import { resolveTheme, SYSTEM, type ThemeChoice } from "../../theme/themes";
import type { Theme } from "../../theme/vars";

/** The colours of one theme as variables of its picture: the theme's own, whichever is on screen. */
function looks(theme: Theme): CSSProperties {
  const { color } = theme;
  return {
    "--look-ground": String(color.paper),
    "--look-bar": String(color.paper100),
    "--look-line": String(color.outline),
    "--look-ink": String(color.ink),
    "--look-quiet": String(color.muted),
    "--look-accent": String(color.accent),
  } as CSSProperties;
}

function Half({ theme }: { theme: Theme }) {
  return (
    <span className="mc-look-half" style={looks(theme)}>
      <span className="mc-look-bar" />
      <span className="mc-look-title" />
      <span className="mc-look-text" />
      <span className="mc-look-button" />
    </span>
  );
}

/**
 * A small picture of the app in a theme: a top bar, a title, a line of text and a button. Follow
 * the system shows Paper and Paper dark side by side.
 */
export function ThemeLook({ choice }: { choice: ThemeChoice }) {
  return (
    <span className="mc-look" aria-hidden="true">
      {choice === SYSTEM ? (
        <>
          <Half theme={resolveTheme("paper", false)} />
          <Half theme={resolveTheme("paper-dark", true)} />
        </>
      ) : (
        <Half theme={resolveTheme(choice, false)} />
      )}
    </span>
  );
}

/** The same theme as one round swatch, for the quick panel: half and half for the system. */
export function ThemeDot({ choice }: { choice: ThemeChoice }) {
  const one = (name: string, dark: boolean) => looks(resolveTheme(name, dark));
  return (
    <span className="mc-look-dot" aria-hidden="true">
      {choice === SYSTEM ? (
        <>
          <span style={one("paper", false)} />
          <span style={one("paper-dark", true)} />
        </>
      ) : (
        <span style={one(choice, false)} />
      )}
    </span>
  );
}
