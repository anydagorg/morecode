/**
 * The updater's state machine, with no I/O: `apply(machine, event)` is the design's transition
 * table (docs/architecture/updates.md, "The state machine"). An event that a state has no row for
 * leaves it as it is. What follows a transition (a check, a download) is `updater.ts`'s to do.
 */
import type { UpdateState } from "../bridge.ts";

export interface Machine {
  readonly state: UpdateState;
  /** The time of the last answered check, which `idle` shows; kept while it is not `idle`. */
  readonly checkedAt: string | null;
}

export type Event =
  /** The Settings toggle. */
  | { readonly type: "toggled"; readonly enabled: boolean }
  /** The timer, or Check now. */
  | { readonly type: "check" }
  /** GitHub answered: `version` is the update, or null for none. */
  | { readonly type: "checked"; readonly at: string; readonly version: string | null }
  /** The check did not get an answer: no network, a timeout, the rate limit, a 5xx… */
  | { readonly type: "check-failed" }
  | { readonly type: "download-started" }
  | { readonly type: "progress"; readonly percent: number }
  /** The file is whole and its sha512 matched. */
  | { readonly type: "downloaded" }
  /** The download failed, or its sha512 did not match. */
  | { readonly type: "download-failed"; readonly message: string }
  /** Restart to update, while a run is going: nothing happens. */
  | { readonly type: "restart-busy" }
  | { readonly type: "restart" }
  /** The user dismissed the password dialog. */
  | { readonly type: "install-cancelled" }
  | {
      readonly type: "install-failed";
      readonly message: string;
      /** The release page, when the .deb can be installed by hand. */
      readonly releasePage?: string;
    }
  | { readonly type: "retry" }
  | { readonly type: "channel-changed" };

/** How the updater starts: for good `unsupported`, else as the toggle says. */
export function initial(unsupported: string | null, enabled: boolean): Machine {
  const state: UpdateState =
    unsupported !== null
      ? { kind: "unsupported", reason: unsupported }
      : enabled
        ? { kind: "idle", checkedAt: null }
        : { kind: "disabled" };
  return { state, checkedAt: null };
}

const idle = (checkedAt: string | null): Machine => ({
  state: { kind: "idle", checkedAt },
  checkedAt,
});

/** The states that a channel change sends back to `idle`: from `checking` to `error`. */
const UNDER_WAY: ReadonlySet<UpdateState["kind"]> = new Set([
  "checking",
  "available",
  "downloading",
  "ready",
  "installing",
  "error",
]);

export function apply(machine: Machine, event: Event): Machine {
  const { state, checkedAt } = machine;
  const to = (next: UpdateState): Machine => ({ state: next, checkedAt });
  if (state.kind === "unsupported") return machine;

  switch (event.type) {
    case "toggled":
      if (!event.enabled) return state.kind === "disabled" ? machine : to({ kind: "disabled" });
      return state.kind === "disabled" ? idle(checkedAt) : machine;
    case "channel-changed":
      return UNDER_WAY.has(state.kind) ? idle(checkedAt) : machine;
    default:
      break;
  }

  switch (state.kind) {
    case "idle":
      return event.type === "check" ? to({ kind: "checking" }) : machine;
    case "checking":
      if (event.type === "check-failed") return idle(checkedAt);
      if (event.type === "checked") {
        return event.version === null
          ? idle(event.at)
          : { state: { kind: "available", version: event.version }, checkedAt: event.at };
      }
      return machine;
    case "available":
      return event.type === "download-started"
        ? to({ kind: "downloading", version: state.version, percent: 0 })
        : machine;
    case "downloading":
      if (event.type === "progress") {
        const percent = Math.min(100, Math.max(0, event.percent));
        return to({ ...state, percent });
      }
      if (event.type === "downloaded") return to({ kind: "ready", version: state.version });
      if (event.type === "download-failed") {
        return to({
          kind: "error",
          version: state.version,
          stage: "download",
          message: event.message,
        });
      }
      return machine;
    case "ready":
      // `restart-busy` is the row "Restart to update, while a run is going": `ready` stays.
      return event.type === "restart"
        ? to({ kind: "installing", version: state.version })
        : machine;
    case "installing":
      if (event.type === "install-cancelled") return to({ kind: "ready", version: state.version });
      if (event.type === "install-failed") {
        return to({
          kind: "error",
          version: state.version,
          stage: "install",
          message: event.message,
          ...(event.releasePage === undefined ? {} : { releasePage: event.releasePage }),
        });
      }
      return machine;
    case "error":
      if (state.stage === "download" && (event.type === "retry" || event.type === "check")) {
        return to({ kind: "checking" });
      }
      if (state.stage === "install" && event.type === "retry") {
        return to({ kind: "ready", version: state.version });
      }
      return machine;
    default:
      // `disabled`: nothing but the toggle moves it.
      return machine;
  }
}
