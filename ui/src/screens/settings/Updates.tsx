import { Download } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Channel, DesktopBridge, UpdateSettings, UpdateState } from "../../shell/desktop";

const CHANNELS: readonly {
  readonly value: Channel;
  readonly label: string;
  readonly note: string;
}[] = [
  { value: "stable", label: "Stable", note: "Releases only." },
  {
    value: "nightly",
    label: "Nightly",
    note: "A build of develop each night; it can break.",
  },
];

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** `2026-12-11T10:00:00Z` → the same moment in this browser's format. */
function when(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/** The sentence under the section: what the shell is doing now, in words the page can show. */
export function stateLine(state: UpdateState): string {
  switch (state.kind) {
    case "unsupported":
      return `Updates are not available for this install (${state.reason}).`;
    case "disabled":
      return "Updates are off. MoreCode does not go online for them.";
    case "idle":
      return state.checkedAt === null ? "Not checked yet." : "Up to date.";
    case "checking":
      return "Checking for a newer version…";
    case "available":
      return `MoreCode ${state.version} is available.`;
    case "downloading":
      return `Downloading MoreCode ${state.version}: ${Math.round(state.percent)}%.`;
    case "ready":
      return `MoreCode ${state.version} is downloaded. Use Restart to update in the top bar.`;
    case "installing":
      return `Installing MoreCode ${state.version}…`;
    case "error":
      return state.stage === "download"
        ? `The update to ${state.version} could not be downloaded: ${state.message}`
        : `The update to ${state.version} could not be installed: ${state.message}`;
  }
}

/**
 * The Updates section of the Settings screen. Shown only with the shell's bridge: the toggle, the
 * channel, the version running, and Check now. Every change goes to the shell, which answers with
 * the settings or the state it now has.
 */
export function Updates({ bridge }: { bridge: DesktopBridge }) {
  const [settings, setSettings] = useState<UpdateSettings | null>(null);
  const [state, setState] = useState<UpdateState | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const show = useCallback((next: UpdateState) => {
    setState(next);
    if (next.kind === "idle") setCheckedAt(next.checkedAt);
    setCheckError(null);
  }, []);

  useEffect(() => {
    let current = true;
    let pushed = false;
    // Subscribe before reading, so a change made while the read is on its way is not lost. A
    // read that answers after a push is older than it, so it is not shown.
    const stop = bridge.updates.onState((next) => {
      pushed = true;
      if (current) show(next);
    });
    Promise.all([bridge.updates.settings(), bridge.updates.state()]).then(
      ([read, now]) => {
        if (!current) return;
        setSettings(read);
        if (!pushed) show(now);
      },
      (error: unknown) => {
        if (current) setReadError(reason(error));
      },
    );
    return () => {
      current = false;
      stop();
    };
  }, [bridge, show]);

  const save = async (change: Partial<Pick<UpdateSettings, "enabled" | "channel">>) => {
    setSaveError(null);
    try {
      setSettings(await bridge.updates.setSettings(change));
    } catch (error) {
      setSaveError(reason(error));
    }
  };

  const check = async () => {
    setChecking(true);
    setCheckError(null);
    try {
      const result = await bridge.updates.check();
      if (result.ok) show(result.state);
      else setCheckError(result.message);
    } catch (error) {
      setCheckError(reason(error));
    } finally {
      setChecking(false);
    }
  };

  const heading = (
    <h2 id="settings-updates" tabIndex={-1}>
      <Download className="lucide" aria-hidden="true" />
      Updates
    </h2>
  );

  if (readError !== null) {
    return (
      <section className="mc-settings-section" aria-labelledby="settings-updates">
        {heading}
        <p className="mc-settings-refusal" role="alert">
          Updates could not be read: {readError}
        </p>
      </section>
    );
  }
  if (settings === null || state === null) {
    return (
      <section className="mc-settings-section" aria-labelledby="settings-updates">
        {heading}
        <p className="mc-settings-muted" role="status">
          Reading the update settings…
        </p>
      </section>
    );
  }

  // A forced-off toggle reads off, whatever the file says: nothing goes online.
  const enabled = settings.enabled && !settings.forcedOff;
  // Check now asks GitHub only where the design allows a check: idle, or a download that failed.
  const canCheck =
    enabled &&
    !checking &&
    (state.kind === "idle" || (state.kind === "error" && state.stage === "download"));
  const line = checkError === null ? stateLine(state) : `The check failed: ${checkError}`;
  const releasePage = checkError === null && state.kind === "error" ? state.releasePage : undefined;

  return (
    <section className="mc-settings-section" aria-labelledby="settings-updates">
      {heading}

      <dl className="mc-settings-facts">
        <dt>Version</dt>
        <dd>{bridge.appVersion}</dd>
        <dt>Last checked</dt>
        <dd>{checkedAt === null ? "Not yet" : when(checkedAt)}</dd>
      </dl>

      <div className="mc-settings-switch">
        <label>
          <input
            type="checkbox"
            aria-describedby="settings-updates-toggle-hint"
            checked={enabled}
            disabled={settings.forcedOff}
            onChange={(event) => {
              // Disabled, it cannot be changed; a change that gets here anyway is ignored.
              if (!settings.forcedOff) void save({ enabled: event.currentTarget.checked });
            }}
          />
          Check for updates
        </label>
        <p id="settings-updates-toggle-hint" className="mc-settings-muted">
          Asks GitHub for a newer version every few hours. When it is off, MoreCode never goes
          online.
        </p>
        {settings.forcedOff && (
          <p className="mc-settings-muted">
            MORECODE_UPDATES=off is set, so updates are off and cannot be changed here.
          </p>
        )}
      </div>

      <fieldset className="mc-settings-channels">
        <legend className="mc-settings-sr">Channel</legend>
        {CHANNELS.map((channel) => (
          <label key={channel.value} className="mc-settings-card">
            <input
              type="radio"
              name="channel"
              value={channel.value}
              checked={settings.channel === channel.value}
              onChange={() => void save({ channel: channel.value })}
            />
            <span className="mc-settings-card-name">{channel.label}</span>
            <span className="mc-settings-card-note">{channel.note}</span>
          </label>
        ))}
      </fieldset>
      <p className="mc-settings-muted">
        Going back to Stable keeps this version until a stable one is newer.
      </p>
      {saveError !== null && (
        <p className="mc-settings-refusal" role="alert">
          MoreCode did not save that: {saveError}
        </p>
      )}

      <p className="mc-settings-summary" role="status">
        {line}
        {releasePage !== undefined && (
          <>
            {" "}
            <a className="mc-settings-release" href={releasePage} target="_blank" rel="noreferrer">
              Release page
            </a>
          </>
        )}
      </p>
      <div className="mc-settings-actions">
        <button
          type="button"
          className="mc-button"
          disabled={!canCheck}
          onClick={() => void check()}
        >
          {checking ? "Checking…" : "Check now"}
        </button>
      </div>
    </section>
  );
}
