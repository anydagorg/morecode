import { Cpu, Palette, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { type FormEvent, useCallback, useState } from "react";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { useDesktop } from "../shell/desktop";
import { EmptyState, ErrorState } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { useTheme } from "../theme/ThemeProvider";
import { SYSTEM, themes } from "../theme/themes";
import { Speed } from "./settings/Speed";
import { TextSize } from "./settings/TextSize";
import { Updates } from "./settings/Updates";
import "./Settings.css";

type Settings = Schemas["Settings"];
type Machine = Schemas["Machine"];
type Update = Schemas["SettingsUpdate"];

/** The screen's first answer: both reads, so the limits can be shown against the machine. */
interface Data {
  readonly settings: Settings;
  readonly machine: Machine;
}

/** `1024` → `1.0 GB`, `512` → `512 MB`. */
export function formatMb(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

/** The memory each of `workers` runs may take from the budget, rounded down. */
export function perRun(budgetMb: number, workers: number): number {
  return workers > 0 ? Math.floor(budgetMb / workers) : 0;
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
  const load = useCallback(async (): Promise<Data> => {
    const [settings, machine] = await Promise.all([
      api.client.GET("/api/settings"),
      api.client.GET("/api/machine"),
    ]);
    return { settings: unwrap(settings), machine: unwrap(machine) };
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
  return <Loaded initial={state.data} />;
}

function Loaded({ initial }: { initial: Data }) {
  const api = useApi();
  const theme = useTheme();
  // Only the desktop shell has updates: in a browser, Docker or the mock API there is no section.
  const desktop = useDesktop();
  const [settings, setSettings] = useState(initial.settings);
  const [machine, setMachine] = useState(initial.machine);
  const [themeError, setThemeError] = useState<string | null>(null);

  const readMachine = useCallback(async () => {
    setMachine(unwrap(await api.client.GET("/api/machine")));
  }, [api]);

  /** Saves the fields given. Resolves to the server's message when it refuses, or `null`. */
  const save = useCallback(
    async (update: Update): Promise<string | null> => {
      try {
        const saved = unwrap(await api.client.PATCH("/api/settings", { body: update }));
        setSettings(saved);
        await readMachine();
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    },
    [api, readMachine],
  );

  const pickTheme = async (name: string) => {
    const previous = theme.choice;
    theme.setChoice(name);
    setThemeError(null);
    const problem = await save({ theme: name });
    if (problem) {
      theme.setChoice(previous);
      setThemeError(problem);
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
        {themeError && <Refusal message={themeError} />}
      </section>

      <TextSize />

      <Limits
        key={`${settings.workers}/${settings.memory_budget_mb}`}
        settings={settings}
        machine={machine}
        save={save}
      />

      <ThisMachine machine={machine} onCalibrated={readMachine} />

      {desktop && <Updates bridge={desktop} />}
    </div>
  );
}

function Limits({
  settings,
  machine,
  save,
}: {
  settings: Settings;
  machine: Machine;
  save: (update: Update) => Promise<string | null>;
}) {
  const [workers, setWorkers] = useState(settings.workers);
  const [memory, setMemory] = useState(settings.memory_budget_mb);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update: Update = {};
  if (workers !== settings.workers) update.workers = workers;
  if (memory !== settings.memory_budget_mb) update.memory_budget_mb = memory;
  const dirty = Object.keys(update).length > 0;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setProblem(await save(update));
    setSaving(false);
  };

  return (
    <section className="mc-settings-section" aria-labelledby="settings-limits">
      <h2 id="settings-limits">
        <SlidersHorizontal className="lucide" aria-hidden="true" />
        Limits
      </h2>
      <form className="mc-settings-form" onSubmit={(event) => void submit(event)}>
        <div className="mc-settings-field">
          <label htmlFor="settings-workers">Workers</label>
          <input
            id="settings-workers"
            type="range"
            min={1}
            max={Math.max(1, machine.cores)}
            step={1}
            value={workers}
            onChange={(event) => setWorkers(Number(event.currentTarget.value))}
          />
          <output htmlFor="settings-workers">{workers}</output>
          <p className="mc-settings-hint">
            From 1 to {machine.cores}, the cores of this machine.
            {machine.cpu_limited_by_cgroup && " A cgroup limits the CPU here."}
          </p>
        </div>

        <div className="mc-settings-field">
          <label htmlFor="settings-memory">Memory budget</label>
          <input
            id="settings-memory"
            type="range"
            min={machine.min_memory_budget_mb}
            max={machine.max_memory_budget_mb}
            step={1}
            value={memory}
            onChange={(event) => setMemory(Number(event.currentTarget.value))}
          />
          <output htmlFor="settings-memory">{formatMb(memory)}</output>
          <p className="mc-settings-hint">
            From {formatMb(machine.min_memory_budget_mb)} to{" "}
            {formatMb(machine.max_memory_budget_mb)}, of {formatMb(machine.memory_mb)} on this
            machine.
            {machine.memory_limited_by_cgroup && " A cgroup limits the memory here."}
          </p>
        </div>

        <p className="mc-settings-summary">
          Up to {workers} {workers === 1 ? "run" : "runs"} at once,{" "}
          {formatMb(perRun(memory, workers))} each.
        </p>

        <div className="mc-settings-actions">
          <button type="submit" className="mc-button" disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save limits"}
          </button>
        </div>
        {problem && <Refusal message={problem} />}
      </form>
    </section>
  );
}

function ThisMachine({
  machine,
  onCalibrated,
}: {
  machine: Machine;
  onCalibrated: () => Promise<void>;
}) {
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
        <Speed calibration={machine.calibration} onCalibrated={onCalibrated} />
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

function Refusal({ message }: { message: string }) {
  return (
    <p className="mc-settings-refusal" role="alert">
      The server did not save that: {message}
    </p>
  );
}
