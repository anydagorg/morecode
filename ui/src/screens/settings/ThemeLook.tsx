import type { CSSProperties } from "react";
import { resolveTheme, SYSTEM, type ThemeChoice } from "../../theme/themes";
import type { Theme } from "../../theme/vars";
import "./ThemeLook.css";

/** The colour of a theme's page, as the variable its swatch reads. */
function looks(theme: Theme): CSSProperties {
  return { "--look-ground": String(theme.color.paper) } as CSSProperties;
}

/** A theme as one round swatch of its colours, for the quick panel: half and half for the system. */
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
