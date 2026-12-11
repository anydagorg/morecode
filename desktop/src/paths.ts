/** Where the server's data and the `morecode` binary are. */
import { isAbsolute, join } from "node:path";

type Env = Readonly<Record<string, string | undefined>>;

/**
 * The server's data directory, resolved as `morecode serve` resolves it: `$MORECODE_HOME`, else
 * `$XDG_DATA_HOME/morecode`, else `$HOME/.local/share/morecode`. Empty variables count as unset.
 */
export function dataDir(env: Env): string {
  if (env.MORECODE_HOME) {
    if (!isAbsolute(env.MORECODE_HOME)) {
      throw new Error(`MORECODE_HOME must be an absolute path, not ${env.MORECODE_HOME}`);
    }
    return env.MORECODE_HOME;
  }
  if (env.XDG_DATA_HOME && isAbsolute(env.XDG_DATA_HOME)) {
    return join(env.XDG_DATA_HOME, "morecode");
  }
  if (env.HOME) return join(env.HOME, ".local/share/morecode");
  throw new Error("set MORECODE_HOME or HOME: there is nowhere to keep MoreCode's data");
}

export interface Install {
  readonly packaged: boolean;
  /** Electron's `process.resourcesPath`. */
  readonly resources: string;
  /** `desktop/` in a checkout. */
  readonly app: string;
}

/**
 * `$MORECODE_BIN`; else, in a package, `morecode` in the resources directory (its `runtime/` and
 * `packs/` beside it); else the checkout's debug build.
 */
export function serverBinary(env: Env, install: Install): string {
  if (env.MORECODE_BIN) return env.MORECODE_BIN;
  return install.packaged
    ? join(install.resources, "morecode")
    : join(install.app, "../target/debug/morecode");
}

/**
 * The window's icon: `icon.png` in a package's resources directory (copied there by
 * electron-builder), else the 512 px PNG of the checkout.
 */
export function windowIcon(install: Install): string {
  return install.packaged
    ? join(install.resources, "icon.png")
    : join(install.app, "build/icons/512x512.png");
}
