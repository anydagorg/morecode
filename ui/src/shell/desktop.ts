// desktop/src/bridge.ts; ui/src/shell/desktop.ts is the same file, and a test holds them equal.
// So it imports nothing: it has to compile in the shell and in the UI.
export type Channel = "stable" | "nightly";

export interface UpdateSettings {
  readonly enabled: boolean;
  readonly channel: Channel;
  /** `MORECODE_UPDATES=off`: the toggle is shown off and cannot be changed. */
  readonly forcedOff: boolean;
}

export type UpdateState =
  | { readonly kind: "unsupported"; readonly reason: string }
  | { readonly kind: "disabled" }
  | { readonly kind: "idle"; readonly checkedAt: string | null }
  | { readonly kind: "checking" }
  | { readonly kind: "available"; readonly version: string }
  | { readonly kind: "downloading"; readonly version: string; readonly percent: number }
  | { readonly kind: "ready"; readonly version: string }
  | { readonly kind: "installing"; readonly version: string }
  | {
      readonly kind: "error";
      readonly version: string;
      readonly stage: "download" | "install";
      readonly message: string;
      /** The release page, when the .deb can be installed by hand. */
      readonly releasePage?: string;
    };

export type CheckResult =
  | { readonly ok: true; readonly state: UpdateState }
  | { readonly ok: false; readonly message: string };

export type RestartResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: "busy" | "cancelled" | "failed";
      readonly message: string;
    };

/** What saving a backup came to. */
export type SaveBackupResult =
  | { readonly ok: true; readonly path: string }
  /** The save dialog was closed without a file. */
  | { readonly ok: false; readonly reason: "cancelled" }
  | { readonly ok: false; readonly reason: "failed"; readonly message: string };

export interface DesktopBridge {
  /** Bumped when this interface changes; the UI uses only a version it knows. */
  readonly version: 3;
  readonly appVersion: string;
  readonly data: {
    /**
     * Asks the server for a backup of all the data (`GET /api/backup`), then a place to save it in
     * a save dialog, and writes the file there.
     */
    saveBackup(): Promise<SaveBackupResult>;
  };
  readonly updates: {
    state(): Promise<UpdateState>;
    /** Called with each new state; returns the function that stops it. */
    onState(listener: (state: UpdateState) => void): () => void;
    check(): Promise<CheckResult>;
    retry(): Promise<void>;
    restart(): Promise<RestartResult>;
    settings(): Promise<UpdateSettings>;
    setSettings(
      change: Partial<Pick<UpdateSettings, "enabled" | "channel">>,
    ): Promise<UpdateSettings>;
  };
}

declare global {
  interface Window {
    readonly morecodeDesktop?: DesktopBridge;
  }
}

/**
 * The IPC channels between the preload and the main process (not the update `Channel` above).
 * `changed` goes from the main process to the page; the others are asked by the page. Those of
 * `updates` start with `updates:`, the backup's with `data:`.
 */
export const IPC = {
  state: "updates:state",
  check: "updates:check",
  retry: "updates:retry",
  restart: "updates:restart",
  settings: "updates:settings",
  setSettings: "updates:set-settings",
  changed: "updates:changed",
  saveBackup: "data:save-backup",
} as const;

/**
 * The page's bridge to the desktop shell, or `null`: in a browser, in Docker, in `dev:mock`, and
 * in a shell whose bridge has a version this UI does not know.
 */
export function useDesktop(): DesktopBridge | null {
  const bridge = typeof window === "undefined" ? undefined : window.morecodeDesktop;
  return bridge?.version === 3 ? bridge : null;
}
