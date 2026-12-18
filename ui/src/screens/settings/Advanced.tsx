import { useCallback, useLayoutEffect, useRef } from "react";
import { type Schemas, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import { readBlind } from "../../blind";
import { readRememberPlace } from "../../shell/keptPlaces";
import { ErrorState } from "../../shell/states";
import { useLoad } from "../../shell/useLoad";
import { readTimerOnTyping } from "../../timerOnTyping";
import { AgentsSection } from "./Agents";
import { ThisMachine } from "./MachineSection";
import { Practice } from "./Practice";
import { Section } from "./parts";
import { TextSize } from "./TextSize";
import { Timer } from "./Timer";

type Machine = Schemas["Machine"];

/** The parts of Advanced a link can lead to (`#/settings?section=…`), by the heading's id. */
export type AdvancedPart = "agents" | "machine" | "practice" | "text" | "timer";

/** What is read when Advanced is opened: the agents' set-up and the three switches. */
function Parts({ machine, part }: { machine: Machine | null; part: AdvancedPart | undefined }) {
  const api = useApi();
  const body = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => {
    const [blind, rememberPlace, timerOnTyping, agents] = await Promise.all([
      readBlind(api),
      readRememberPlace(api),
      readTimerOnTyping(api),
      api.client.GET("/api/agents").then(unwrap),
    ]);
    return { blind, rememberPlace, timerOnTyping, agents };
  }, [api]);
  const state = useLoad(load);
  const ready = state.status === "ready" && machine !== null;

  // Opened at a part: it comes into view and takes the focus.
  useLayoutEffect(() => {
    if (!ready || !part) return;
    const heading = body.current?.querySelector<HTMLElement>(`#settings-${part}`);
    // jsdom lays nothing out, and has no `scrollIntoView`.
    heading?.scrollIntoView?.({ block: "start" });
    heading?.focus({ preventScroll: true });
  }, [ready, part]);

  if (state.status === "loading") {
    return (
      <p className="mc-settings-muted" role="status">
        Reading the settings…
      </p>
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
  const { blind, rememberPlace, timerOnTyping, agents } = state.data;
  return (
    <div ref={body} className="mc-settings-advanced-body">
      <Practice blind={blind} rememberPlace={rememberPlace} />
      <Timer timerOnTyping={timerOnTyping} />
      <TextSize />
      <AgentsSection agents={agents} />
      {machine && <ThisMachine machine={machine} />}
    </div>
  );
}

/**
 * Advanced, folded: what most people never change. The parts are read and drawn only once it is
 * open (a link to one opens it).
 */
export function Advanced({
  machine,
  open,
  onToggle,
  part,
}: {
  machine: Machine | null;
  open: boolean;
  onToggle: (open: boolean) => void;
  part: AdvancedPart | undefined;
}) {
  return (
    <Section id="advanced" title="Advanced">
      <details
        className="mc-settings-fold"
        open={open}
        onToggle={(event) => onToggle(event.currentTarget.open)}
      >
        <summary>
          <span className="mc-settings-row-title">Show advanced settings</span>
          <span className="mc-settings-row-note">
            Agents (MCP), this machine, hide topics until solved, open where you left off, start the
            timer when you type, the other text sizes.
          </span>
        </summary>
        {open && <Parts machine={machine} part={part} />}
      </details>
    </Section>
  );
}
