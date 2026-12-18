import { ShieldCheck } from "lucide-react";
import type { Schemas } from "../../api/client";

type Machine = Schemas["Machine"];

/** `1024` → `1.0 GB`, `512` → `512 MB`. */
export function formatMb(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

const SANDBOX_LEVEL: Record<Machine["sandbox"]["level"], { badge: string; note: string }> = {
  full: { badge: "Full", note: "Every layer is on." },
  container: { badge: "Container", note: "The container is the sandbox." },
  degraded: { badge: "Degraded", note: "Only the resource limits hold. Runs are less isolated." },
};

/** This machine: its cores and memory, what runs are doing, and how the sandbox isolates them. */
export function ThisMachine({ machine }: { machine: Machine }) {
  const { sandbox, load } = machine;
  const level = SANDBOX_LEVEL[sandbox.level];
  return (
    <section className="mc-settings-sub" aria-labelledby="settings-machine">
      <h3 id="settings-machine" tabIndex={-1} className="mc-settings-subheading">
        This machine
      </h3>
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

      <h4 className="mc-settings-subhead">
        <ShieldCheck className="lucide" aria-hidden="true" />
        Sandbox
        <span className={`mc-settings-level mc-settings-level-${sandbox.level}`}>
          {level.badge}
        </span>
      </h4>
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
