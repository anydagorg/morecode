import { Cpu, Palette, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useCallback, useState } from "react";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { readBlind } from "../blind";
import { useDesktop } from "../shell/desktop";
import { EmptyState, ErrorState } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { useTheme } from "../theme/ThemeProvider";
import { SYSTEM, themes } from "../theme/themes";
import { Practice } from "./settings/Practice";
import { TextSize } from "./settings/TextSize";
import { Updates } from "./settings/Updates";
import "./Settings.css";

type Machine = Schemas["Machine"];

/** `1024` → `1.0 GB`, `512` → `512 MB`. */
export function formatMb(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

const SANDBOX_LEVEL: Record<Machine["sandbox"]["level"], string> = {
  full: "Full: every layer is on.",
  container: "Container: the container is the sandbox.",
  degraded: "Degraded: only the resource limits hold. Runs are less isolated.",
};

/** `paper-dark` → `Paper dark`. */
function themeLabel(name: string): string {
  const words = name.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function Settings() {
  const api = useApi();
  const load = useCallback(async () => {
    const [machine, blind] = await Promise.all([
      api.client.GET("/api/machine").then(unwrap),
      readBlind(api),
    ]);
    return { machine, blind };
  }, [api]);
  const state = useLoad(load);

  // The title is there from the first frame, so the page is named while the answer is on its way.
  if (state.status === "loading") {
    return (
      <EmptyState icon={SlidersHorizontal} title="Settings">
        <p role="status">Reading the settings…</p>
      </EmptyState>
    );
  }
  if (state.status === "error") {
    return (
      <ErrorState
        title="The settings could not be read"
        error={state.error}
        onRetry={state.reload}
      />
    );
  }
  return <Loaded {...state.data} />;
}

function Loaded({ machine, blind }: { machine: Machine; blind: boolean }) {
  const api = useApi();
  const theme = useTheme();
  // Only the desktop shell has updates: in a browser, Docker or the mock API there is no section.
  const desktop = useDesktop();
  const [themeError, setThemeError] = useState<string | null>(null);

  const pickTheme = async (name: string) => {
    const previous = theme.choice;
    theme.setChoice(name);
    setThemeError(null);
    try {
      unwrap(await api.client.PATCH("/api/settings", { body: { theme: name } }));
    } catch (error) {
      theme.setChoice(previous);
      setThemeError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <div className="mc-settings">
      <h1 className="mc-settings-title">Settings</h1>

      <section className="mc-settings-section" aria-labelledby="settings-theme">
        <h2 id="settings-theme">
          <Palette className="lucide" aria-hidden="true" />
          Theme
        </h2>
        <fieldset className="mc-settings-themes">
          <legend className="mc-settings-sr">Theme</legend>
          {[
            {
              value: SYSTEM,
              label: "Follow the system",
              note: "Paper, or Paper dark when the desktop is dark.",
            },
            ...themes.map((t) => ({
              value: t.name,
              label: themeLabel(t.name),
              note: `${t.color.scheme === "dark" ? "Dark" : "Light"} theme.`,
            })),
          ].map((choice) => (
            <label key={choice.value} className="mc-settings-card">
              <input
                type="radio"
                name="theme"
                value={choice.value}
                checked={theme.choice === choice.value}
                onChange={() => void pickTheme(choice.value)}
              />
              <span className="mc-settings-card-name">{choice.label}</span>
              <span className="mc-settings-card-note">{choice.note}</span>
            </label>
          ))}
        </fieldset>
        {themeError && (
          <p className="mc-settings-refusal" role="alert">
            The server did not save that: {themeError}
          </p>
        )}
      </section>

      <TextSize />

      <Practice blind={blind} />

      <ThisMachine machine={machine} />

      {desktop && <Updates bridge={desktop} />}
    </div>
  );
}

function ThisMachine({ machine }: { machine: Machine }) {
  const { sandbox, load } = machine;
  return (
    <section className="mc-settings-section" aria-labelledby="settings-machine">
      <h2 id="settings-machine">
        <Cpu className="lucide" aria-hidden="true" />
        This machine
      </h2>
      <dl className="mc-settings-facts">
        <dt>Cores</dt>
        <dd>
          {machine.cores}
          {machine.cpu_limited_by_cgroup && " (limited by a cgroup)"}
        </dd>
        <dt>Memory</dt>
        <dd>
          {formatMb(machine.memory_mb)}
          {machine.memory_limited_by_cgroup && " (limited by a cgroup)"}
        </dd>
        <dt>Now</dt>
        <dd>
          {load.running} running, {load.queued} waiting, {formatMb(load.reserved_mb)} reserved
        </dd>
      </dl>

      <h3 className="mc-settings-subhead">
        <ShieldCheck className="lucide" aria-hidden="true" />
        Sandbox
      </h3>
      <p>{SANDBOX_LEVEL[sandbox.level]}</p>
      <ul className="mc-settings-layers">
        {sandbox.layers.map((layer) => (
          <li key={layer.name}>
            <span className={layer.available ? "mc-settings-on" : "mc-settings-off"}>
              {layer.available ? "On" : "Off"}
            </span>{" "}
            <strong>{layer.name}</strong>: {layer.detail}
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
