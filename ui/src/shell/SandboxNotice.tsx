import { ShieldAlert, X } from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { SettingsLink } from "./SettingsDialog";
import "./SandboxNotice.css";

type Level = Schemas["Machine"]["sandbox"]["level"];

interface Notice {
  /** True while the sandbox is degraded and the notice has not been dismissed. */
  readonly show: boolean;
  readonly dismiss: () => void;
}

/** Without a provider (a part rendered alone) there is nothing to say. */
const NoticeContext = createContext<Notice>({ show: false, dismiss: () => {} });

/**
 * Reads the sandbox level once, from `GET /api/machine`, and remembers a dismissal for as long as the
 * page lives: one dismissal covers the Practice screen and the workspace, and a reload asks again.
 * Without an answer there is no notice, as the level is not known.
 */
export function SandboxNoticeProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const [level, setLevel] = useState<Level | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.client
      .GET("/api/machine", { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setLevel(unwrap(result).sandbox.level);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [api]);

  const notice = useMemo<Notice>(
    () => ({ show: level === "degraded" && !dismissed, dismiss: () => setDismissed(true) }),
    [level, dismissed],
  );
  return <NoticeContext value={notice}>{children}</NoticeContext>;
}

/**
 * Says what a run can reach when the sandbox is degraded, and where the report is. Nothing for
 * `full` or `container`, once dismissed, or while the level is unknown. It is a named region with
 * its words, so it does not rely on its colour.
 */
export function SandboxNotice() {
  const { show, dismiss } = useContext(NoticeContext);
  if (!show) return null;
  return (
    <section className="mc-sandbox-notice" aria-label="Sandbox warning">
      <ShieldAlert className="lucide" aria-hidden="true" />
      <p className="mc-sandbox-text">
        <strong>The sandbox is degraded.</strong> A run or a submission is not fully isolated: your
        code can read the files this user can read, see other programs' environments and reach local
        sockets. <SettingsLink section="machine">See the sandbox report in Settings</SettingsLink>.
      </p>
      <button
        type="button"
        className="mc-sandbox-dismiss"
        aria-label="Dismiss the sandbox warning"
        title="Dismiss"
        onClick={dismiss}
      >
        <X aria-hidden="true" />
      </button>
    </section>
  );
}
