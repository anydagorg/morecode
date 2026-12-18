/*
 * The status dot of the redesign (docs/design/mvp.md, "Two indicators"; docs/architecture/ui.md,
 * "Shared parts"): a problem's or a topic's state in a 16 px circle, or 22 px with the topic's
 * number in it on the learning path. Its accessible name is the state, so it never relies on colour.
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

export function StatusDot({ status, number }: { status: Status; number?: number }) {
  const numbered = number !== undefined;
  return (
    <span
      className={`mc-dot${numbered ? " mc-dot-numbered" : ""}`}
      data-status={status}
      role="img"
      aria-label={STATUS_NAMES[status]}
    >
      {numbered ? (
        <span className="mc-dot-number" aria-hidden="true">
          {number}
        </span>
      ) : (
        status === "done" && (
          <svg className="mc-dot-tick" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6.5 12.5l3.5 3.5 7.5-8" />
          </svg>
        )
      )}
    </span>
  );
}
