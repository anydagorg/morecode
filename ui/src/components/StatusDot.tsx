/*
 * The status dot of the redesign (docs/design/mvp.md, "Two indicators"; docs/architecture/ui.md,
 * "Shared parts"): a problem's or a topic's state in a 16 px circle, the same on every screen
 * (topics have no number, B13). Its accessible name is the state, so it never relies on colour.
 */
import type { Schemas } from "../api/client";
import "./indicators.css";

export type Status = "done" | "progress" | "todo";

/** The state's name, which is the dot's accessible name. */
export const STATUS_NAMES: Readonly<Record<Status, string>> = {
  done: "Done",
  progress: "In progress",
  todo: "Not started",
};

/** The dot for the server's state of a topic. */
export const STATUS_OF: Readonly<Record<Schemas["TopicState"], Status>> = {
  done: "done",
  in_progress: "progress",
  not_started: "todo",
};

export function StatusDot({
  status,
  name = STATUS_NAMES[status],
}: {
  status: Status;
  /** What it says when the state has a word of its own: a quiz is "Passed". */
  name?: string;
}) {
  return (
    <span className="mc-dot" data-status={status} role="img" aria-label={name}>
      {status === "done" && (
        <svg className="mc-dot-tick" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4.75 8.25l2.25 2.25 4.25-4.75" />
        </svg>
      )}
    </span>
  );
}
