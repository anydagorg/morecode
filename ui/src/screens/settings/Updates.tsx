import { useCallback, useEffect, useState } from "react";
import type { Channel, DesktopBridge, UpdateSettings, UpdateState } from "../../shell/desktop";
import { shownPercent, useUpdateActions } from "../../shell/updates";
import { Row, Section } from "./parts";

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
      return `Downloading MoreCode ${state.version}: ${shownPercent(state.percent)}%.`;
    case "ready":
      return `MoreCode ${state.version} is downloaded.`;
    case "installing":
      return `Installing MoreCode ${state.version}…`;
    case "error":
      return state.stage === "download"
        ? `The update to ${state.version} could not be downloaded: ${state.message}`
        : `The update to ${state.version} could not be installed: ${state.message}`;
  }
}

/** The section's one button does the next thing there is to do; disabled while the shell is at it. */
function NextButton({
  state,
  checking,
  check,
  actions,
}: {
  state: UpdateState;
  checking: boolean;
  check: () => void;
  actions: ReturnType<typeof useUpdateActions>;
}) {
  const [words, act]: [string, (() => void)?] =
    checking || state.kind === "checking"
      ? ["Checking…"]
      : state.kind === "available"
        ? ["Download", actions.download]
        : state.kind === "downloading"
          ? [`Downloading ${shownPercent(state.percent)}%`]
          : state.kind === "ready"
            ? ["Restart to update", actions.restart]
            : state.kind === "installing"
              ? ["Installing…"]
              : state.kind === "error"
                ? ["Retry", actions.retry]
                : ["Check now", state.kind === "idle" ? check : undefined];
  return (
    <button type="button" className="mc-button" disabled={act === undefined} onClick={act}>
      {words}
    </button>
  );
}

/**
 * The Updates section of the Settings screen. Shown only with the shell's bridge: the toggle, the
 * channel, the version running, and Check now, then Download and Restart to update. Every change
 * goes to the shell, which answers with the settings or the state it now has.
 */
export function Updates({ bridge }: { bridge: DesktopBridge }) {
  const [settings, setSettings] = useState<UpdateSettings | null>(null);
  const [state, setState] = useState<UpdateState | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const actions = useUpdateActions(bridge);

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

  if (readError !== null) {
    return (
      <Section id="updates" title="Updates">
        <p className="mc-settings-refusal" role="alert">
          Updates could not be read: {readError}
        </p>
      </Section>
    );
  }
  if (settings === null || state === null) {
    return (
      <Section id="updates" title="Updates">
        <p className="mc-settings-muted" role="status">
          Reading the update settings…
        </p>
      </Section>
    );
  }

  // A forced-off toggle reads off, whatever the file says: nothing goes online.
  const enabled = settings.enabled && !settings.forcedOff;
  const line =
    checkError !== null
      ? `The check failed: ${checkError}`
      : ((state.kind === "ready" ? actions.note : null) ?? stateLine(state));
  const releasePage = checkError === null && state.kind === "error" ? state.releasePage : undefined;

  return (
    <Section id="updates" title="Updates">
      <Row
        id="settings-updates-toggle"
        title="Look for updates"
        note="Asks GitHub for a newer version. Off, MoreCode never goes online."
      >
        <input
          type="checkbox"
          role="switch"
          className="mc-settings-switch-input"
          aria-labelledby="settings-updates-toggle"
          aria-describedby="settings-updates-toggle-note"
          checked={enabled}
          aria-checked={enabled}
          disabled={settings.forcedOff}
          onChange={(event) => {
            // Disabled, it cannot be changed; a change that gets here anyway is ignored.
            if (!settings.forcedOff) void save({ enabled: event.currentTarget.checked });
          }}
        />
      </Row>
      {settings.forcedOff && (
        <p className="mc-settings-muted">
          MORECODE_UPDATES=off is set, so updates are off and cannot be changed here.
        </p>
      )}

      {enabled && (
        <>
          <Row
            id="settings-channel"
            title="Channel"
            note={
              <>
                {CHANNELS.find((channel) => channel.value === settings.channel)?.note} Going back to
                Stable keeps this version until a stable one is newer.
              </>
            }
          >
            <div
              className="mc-settings-segment"
              role="radiogroup"
              aria-labelledby="settings-channel"
              aria-describedby="settings-channel-note"
            >
              {CHANNELS.map((channel) => (
                <label key={channel.value}>
                  <input
                    type="radio"
                    name="channel"
                    value={channel.value}
                    checked={settings.channel === channel.value}
                    onChange={() => void save({ channel: channel.value })}
                  />
                  <span>{channel.label}</span>
                </label>
              ))}
            </div>
          </Row>
          <Row
            id="settings-check"
            title="MoreCode up to date?"
            note={
              <>
                Version {bridge.appVersion}.
                {/* Only `idle` says when: with an update found, "not yet" would be wrong. */}
                {(checkedAt !== null || state?.kind === "idle") &&
                  ` Last checked ${checkedAt === null ? "not yet" : when(checkedAt)}.`}
              </>
            }
          >
            <NextButton
              state={state}
              checking={checking}
              check={() => void check()}
              actions={actions}
            />
          </Row>
        </>
      )}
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
    </Section>
  );
}
