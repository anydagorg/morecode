import { ShieldCheck } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { readBlind } from "../blind";
import { useDesktop } from "../shell/desktop";
import { readRememberPlace } from "../shell/keptPlaces";
import { ErrorState } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { SYSTEM, themes } from "../theme/themes";
import { AgentsSection } from "./settings/Agents";
import { useThemePick } from "./settings/hooks";
import { Practice } from "./settings/Practice";
import { TextSize } from "./settings/TextSize";
import { ThemeLook } from "./settings/ThemeLook";
import { Updates } from "./settings/Updates";
import "./Settings.css";

type Machine = Schemas["Machine"];
type Agents = Schemas["Agents"];

/** `1024` → `1.0 GB`, `512` → `512 MB`. */
export function formatMb(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

const SANDBOX_LEVEL: Record<Machine["sandbox"]["level"], { badge: string; note: string }> = {
  full: { badge: "Full", note: "Every layer is on." },
  container: { badge: "Container", note: "The container is the sandbox." },
  degraded: { badge: "Degraded", note: "Only the resource limits hold. Runs are less isolated." },
};

/** `paper-dark` → `Paper dark`. */
function themeLabel(name: string): string {
  const words = name.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A section's heading is `settings-<name>`. */
export type SettingsSection = "theme" | "text" | "practice" | "agents" | "machine" | "updates";

/** What the menu on the left shows, one at a time. */
type Pane = "appearance" | "practice" | "agents" | "updates" | "machine";

const PANE_OF: Record<SettingsSection, Pane> = {
  theme: "appearance",
  text: "appearance",
  practice: "practice",
  agents: "agents",
  updates: "updates",
  machine: "machine",
};

const PANES: readonly { id: Pane; label: string; note: string }[] = [
  { id: "appearance", label: "Appearance", note: "Theme and text size" },
  { id: "practice", label: "Practice", note: "Hidden topics, where you left off" },
  { id: "agents", label: "Agents", note: "MoreCode in an AI agent" },
  { id: "updates", label: "Updates", note: "New versions" },
  { id: "machine", label: "This machine", note: "Sandbox, cores, memory" },
];

/** What the [settings dialog](../shell/SettingsDialog.tsx) holds, under its title. */
export function Settings({ section }: { section?: SettingsSection | undefined }) {
  const api = useApi();
  const load = useCallback(async () => {
    const [machine, blind, rememberPlace, agents] = await Promise.all([
      api.client.GET("/api/machine").then(unwrap),
      readBlind(api),
      readRememberPlace(api),
      api.client.GET("/api/agents").then(unwrap),
    ]);
    return { machine, blind, rememberPlace, agents };
  }, [api]);
  const state = useLoad(load);

  return (
    <div className="mc-settings">
      {state.status === "loading" && (
        <p className="mc-settings-pane" role="status">
          Reading the settings…
        </p>
      )}
      {state.status === "error" && (
        <div className="mc-settings-pane">
          <ErrorState
            title="The settings could not be read"
            error={state.error}
            onRetry={state.reload}
          />
        </div>
      )}
      {state.status === "ready" && <Loaded {...state.data} section={section} />}
    </div>
  );
}

function Loaded({
  machine,
  blind,
  rememberPlace,
  agents,
  section,
}: {
  machine: Machine;
  blind: boolean;
  rememberPlace: boolean;
  agents: Agents;
  section: SettingsSection | undefined;
}) {
  // Only the desktop shell has updates: in a browser, Docker or the mock API there is no section.
  const desktop = useDesktop();
  const panes = PANES.filter((pane) => pane.id !== "updates" || desktop);
  const asked = section && PANE_OF[section];
  const [pane, setPane] = useState<Pane>(
    asked && panes.some((p) => p.id === asked) ? asked : "appearance",
  );
  const body = useRef<HTMLDivElement>(null);

  // Opened at a section: it comes to the top and takes the focus.
  useLayoutEffect(() => {
    const box = body.current;
    const heading = section && box?.querySelector<HTMLElement>(`#settings-${section}`);
    if (!box || !heading) return;
    box.scrollTop += heading.getBoundingClientRect().top - box.getBoundingClientRect().top;
    heading.focus({ preventScroll: true });
  }, [section]);

  return (
    <>
      <nav className="mc-settings-menu" aria-label="Settings sections">
        {panes.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={item.id === pane ? "true" : undefined}
            onClick={() => {
              setPane(item.id);
              if (body.current) body.current.scrollTop = 0;
            }}
          >
            <span className="mc-settings-menu-name">{item.label}</span>
            <span className="mc-settings-menu-note">{item.note}</span>
          </button>
        ))}
      </nav>
      <div className="mc-settings-pane" ref={body}>
        {pane === "appearance" && (
          <>
            <ThemeSection />
            <TextSize />
          </>
        )}
        {pane === "practice" && <Practice blind={blind} rememberPlace={rememberPlace} />}
        {pane === "agents" && <AgentsSection agents={agents} />}
        {pane === "updates" && desktop && <Updates bridge={desktop} />}
        {pane === "machine" && <ThisMachine machine={machine} />}
      </div>
    </>
  );
}

function ThemeSection() {
  const { choice, pick, error } = useThemePick();
  const choices = [
    {
      value: SYSTEM,
      label: "Follow the system",
      note: "Paper, or Paper dark when the desktop is dark",
    },
    ...themes.map((t) => ({
      value: t.name,
      label: themeLabel(t.name),
      note: t.color.scheme === "dark" ? "Dark" : "Light",
    })),
  ];
  return (
    <section className="mc-settings-section" aria-labelledby="settings-theme">
      <h2 id="settings-theme" tabIndex={-1}>
        Theme
      </h2>
      <fieldset className="mc-settings-themes">
        <legend className="mc-settings-sr">Theme</legend>
        {choices.map((one) => (
          <label key={one.value} className="mc-settings-theme">
            <input
              type="radio"
              name="theme"
              value={one.value}
              checked={choice === one.value}
              onChange={() => void pick(one.value)}
            />
            <ThemeLook choice={one.value} />
            <span className="mc-settings-card-name">{one.label}</span>
            <span className="mc-settings-card-note">{one.note}</span>
          </label>
        ))}
      </fieldset>
      {error && (
        <p className="mc-settings-refusal" role="alert">
          The server did not save that: {error}
        </p>
      )}
    </section>
  );
}

function ThisMachine({ machine }: { machine: Machine }) {
  const { sandbox, load } = machine;
  const level = SANDBOX_LEVEL[sandbox.level];
  return (
    <section className="mc-settings-section" aria-labelledby="settings-machine">
      <h2 id="settings-machine" tabIndex={-1}>
        This machine
      </h2>
      <dl className="mc-settings-tiles">
        <div>
          <dt>Cores</dt>
          <dd>{machine.cores}</dd>
          {machine.cpu_limited_by_cgroup && (
            <dd className="mc-settings-tile-note">Limited by a cgroup</dd>
          )}
        </div>
        <div>
          <dt>Memory</dt>
          <dd>{formatMb(machine.memory_mb)}</dd>
          {machine.memory_limited_by_cgroup && (
            <dd className="mc-settings-tile-note">Limited by a cgroup</dd>
          )}
        </div>
        <div>
          <dt>Now</dt>
          <dd>{load.running + load.queued === 0 ? "Idle" : "Busy"}</dd>
          <dd className="mc-settings-tile-note">
            {load.running} running, {load.queued} waiting, {formatMb(load.reserved_mb)} reserved
          </dd>
        </div>
      </dl>

      <h3 className="mc-settings-subhead">
        <ShieldCheck className="lucide" aria-hidden="true" />
        Sandbox
        <span className={`mc-settings-level mc-settings-level-${sandbox.level}`}>
          {level.badge}
        </span>
      </h3>
      <p className="mc-settings-muted">{level.note}</p>
      <ul className="mc-settings-layers">
        {sandbox.layers.map((layer) => (
          <li key={layer.name}>
            <span className={layer.available ? "mc-settings-on" : "mc-settings-off"}>
              {layer.available ? "On" : "Off"}
            </span>
            <span>
              <strong>{layer.name}</strong>: {layer.detail}
            </span>
          </li>
        ))}
      </ul>
      <details>
        <summary>Full report</summary>
        <pre className="mc-settings-report">{sandbox.report}</pre>
      </details>
    </section>
  );
}
