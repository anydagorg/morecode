import { Bot, Check, Copy, Link2 } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { Schemas } from "../../api/client";
import { whenSaid } from "../progress/RecentSubmissions";
import "./Agents.css";

type Agents = Schemas["Agents"];
type AgentId = Schemas["AgentId"];

/** `For every project (leave out `--global`):` with the backticked names as code. */
function Prose({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((part, at) =>
        // Every other part is between backticks. Parts never move, so their place is their key.
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed string
        at % 2 === 1 ? <code key={at}>{part}</code> : <span key={at}>{part}</span>,
      )}
    </>
  );
}

/** How long "Copied" stays on the button. */
const COPIED_MS = 2000;

/**
 * A command or JSON to copy, as it is copied. When the clipboard refuses, the text is selected so
 * that Ctrl+C copies it.
 */
export function CopyBlock({ text, label }: { text: string; label: string }) {
  const [said, setSaid] = useState<"copied" | "select" | null>(null);
  const block = useRef<HTMLPreElement>(null);

  useEffect(() => {
    if (said !== "copied") return;
    const done = setTimeout(() => setSaid(null), COPIED_MS);
    return () => clearTimeout(done);
  }, [said]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid("copied");
    } catch {
      const shown = block.current;
      const selection = window.getSelection();
      if (shown && selection) {
        selection.selectAllChildren(shown);
      }
      setSaid("select");
    }
  };

  return (
    <div className="mc-agents-copy">
      <pre ref={block} className="mc-agents-text">
        <code>{text}</code>
      </pre>
      <button type="button" className="mc-button" aria-label={label} onClick={() => void copy()}>
        {said === "copied" ? (
          <Check className="lucide" aria-hidden="true" />
        ) : (
          <Copy className="lucide" aria-hidden="true" />
        )}
        {said === "copied" ? "Copied" : "Copy"}
      </button>
      <span className="mc-settings-sr" role="status">
        {said === "copied" && "Copied"}
      </span>
      {said === "select" && (
        <p className="mc-settings-hint" role="alert">
          The clipboard is not available here: the text is selected, press Ctrl+C to copy it.
        </p>
      )}
    </div>
  );
}

/** "Last used by an agent 5 minutes ago, claude-code, calling list_problems". */
export function lastUseLine(used: Agents["last_use"], now = Date.now()): string {
  if (!used) return "No agent has used MoreCode yet.";
  const when = whenSaid(used.at, now);
  // "Just now" and "Yesterday" begin a sentence elsewhere; here they follow it.
  const at = /ago$/.test(when) ? when : when.charAt(0).toLowerCase() + when.slice(1);
  const on = /^\d/.test(at) && !/ago$/.test(at) ? `on ${at}` : at;
  return `Last used by an agent ${on}, ${used.client}, calling ${used.tool}.`;
}

/** How to set up an agent with MoreCode's MCP server, and when one last used it. */
export function AgentsSection({ agents }: { agents: Agents }) {
  const [tab, setTab] = useState<AgentId>(agents.setup[0]?.agent ?? "claude-code");
  const tabs = useRef<HTMLDivElement>(null);
  const shown = agents.setup.find((setup) => setup.agent === tab) ?? agents.setup[0];

  const move = (event: KeyboardEvent) => {
    const at = agents.setup.findIndex((setup) => setup.agent === tab);
    const count = agents.setup.length;
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: count - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = agents.setup[(to + count) % count];
    if (!next) return;
    setTab(next.agent);
    tabs.current?.querySelector<HTMLElement>(`#settings-agent-${next.agent}`)?.focus();
  };

  return (
    <section className="mc-settings-section" aria-labelledby="settings-agents">
      <h2 id="settings-agents" tabIndex={-1}>
        <Bot className="lucide" aria-hidden="true" />
        Agents
      </h2>
      <p className="mc-agents-lead">
        An AI agent can use MoreCode through its MCP server, <code>morecode mcp</code>: copy its
        setup and run it in a terminal. What the agent solves shows here.
      </p>

      {agents.link && (
        <div className="mc-agents-link">
          <h3 className="mc-settings-subhead">
            <Link2 className="lucide" aria-hidden="true" />
            The <code>morecode</code> command
          </h3>
          <p>
            This app is an AppImage, so link it once as the <code>morecode</code> command that the
            setup runs. Keep the AppImage where it is; if you move it, link it again.
          </p>
          <CopyBlock
            text={agents.link.join("\n")}
            label="Copy the commands that link the AppImage"
          />
        </div>
      )}

      <div className="mc-agents-tabs" role="tablist" aria-label="Agent" ref={tabs} onKeyDown={move}>
        {agents.setup.map((setup) => (
          <button
            key={setup.agent}
            id={`settings-agent-${setup.agent}`}
            type="button"
            role="tab"
            aria-selected={setup.agent === shown?.agent}
            aria-controls="settings-agent-panel"
            tabIndex={setup.agent === shown?.agent ? 0 : -1}
            onClick={() => setTab(setup.agent)}
          >
            {setup.name}
          </button>
        ))}
      </div>
      {shown && (
        <div
          id="settings-agent-panel"
          className="mc-agents-panel"
          role="tabpanel"
          aria-labelledby={`settings-agent-${shown.agent}`}
        >
          {shown.steps.map((step) => (
            <div key={step.text} className="mc-agents-step">
              <p>
                <Prose text={step.what} />
              </p>
              <CopyBlock
                text={step.text}
                label={`Copy the ${step.kind === "json" ? "JSON" : "command"} for ${shown.name}`}
              />
            </div>
          ))}
        </div>
      )}

      <p className="mc-agents-used">{lastUseLine(agents.last_use)}</p>
    </section>
  );
}
