import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { useDataVersion } from "../shell/dataChange";
import { useDesktop } from "../shell/desktop";
import { useLoad } from "../shell/useLoad";
import { About } from "./settings/About";
import { Advanced, type AdvancedPart } from "./settings/Advanced";
import { Appearance } from "./settings/Appearance";
import { type Outcome, Progress } from "./settings/Progress";
import { Updates } from "./settings/Updates";
import "./Settings.css";

export { formatMb } from "./settings/MachineSection";

/** `?section=` of `#/settings`: which part of Advanced a link leads to. */
const PARTS: readonly AdvancedPart[] = ["agents", "machine", "practice", "text", "timer"];
/** A link's address: the settings, with Advanced open at `part`. */
export const settingsAt = (part: AdvancedPart) => `/settings?section=${part}`;

/**
 * `#/settings` (M14): Appearance, Your progress, Updates (the desktop app's only), Advanced, folded,
 * and About. Changes apply and are saved at once. After the data is cleared or replaced the page
 * starts again on what the server has now, but keeps what it said about it.
 */
export function Settings() {
  const version = useDataVersion();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  return (
    <div className="mc-page">
      <div className="mc-page-inner">
        <h1 className="mc-page-title">Settings</h1>
        <Loaded key={version} outcome={outcome} onOutcome={setOutcome} />
      </div>
    </div>
  );
}

function Loaded({
  outcome,
  onOutcome,
}: {
  outcome: Outcome | null;
  onOutcome: (outcome: Outcome | null) => void;
}) {
  const api = useApi();
  const desktop = useDesktop();
  const [params] = useSearchParams();
  const asked = params.get("section");
  const part = PARTS.find((one) => one === asked);
  const [open, setOpen] = useState(part !== undefined);
  useEffect(() => {
    if (part) setOpen(true);
  }, [part]);

  // Two reads, each on its own: one failing leaves the other's part of the page as it was.
  const readMachine = useLoad(
    useCallback(async () => unwrap(await api.client.GET("/api/machine")), [api]),
  );
  const readHealth = useLoad(
    useCallback(async () => unwrap(await api.client.GET("/api/health")), [api]),
  );
  const machine = readMachine.status === "ready" ? readMachine.data : null;

  return (
    <div className="mc-settings">
      <Appearance />
      <Progress
        dataDir={machine?.data_dir ?? null}
        inContainer={machine?.sandbox.level === "container"}
        outcome={outcome}
        onOutcome={onOutcome}
      />
      {desktop && <Updates bridge={desktop} />}
      <Advanced machine={machine} open={open} onToggle={setOpen} part={part} />
      <About version={readHealth.status === "ready" ? readHealth.data.version : null} />
    </div>
  );
}
