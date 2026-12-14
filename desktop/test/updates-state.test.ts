/** The state machine: each row of the design's table, then random sequences of events. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { UpdateState } from "../src/bridge.ts";
import { apply, type Event, initial, type Machine } from "../src/updates/state.ts";

const at = "2026-12-11T10:00:00.000Z";
const later = "2026-12-11T14:00:00.000Z";
const v = "0.2.1";

const STATES: Record<UpdateState["kind"], UpdateState> = {
  unsupported: { kind: "unsupported", reason: "not an install" },
  disabled: { kind: "disabled" },
  idle: { kind: "idle", checkedAt: at },
  checking: { kind: "checking" },
  available: { kind: "available", version: v },
  downloading: { kind: "downloading", version: v, percent: 40 },
  ready: { kind: "ready", version: v },
  installing: { kind: "installing", version: v },
  error: { kind: "error", version: v, stage: "download", message: "no" },
};
const installError: UpdateState = { kind: "error", version: v, stage: "install", message: "no" };

const machine = (state: UpdateState): Machine => ({ state, checkedAt: at });
const reached = (state: UpdateState, ...events: Event[]) =>
  events.reduce(apply, machine(state)).state;

describe("each row of the design's table", () => {
  it("start-up: not an install this can update is unsupported, for good", () => {
    const start = initial("the AppImage's folder is read-only", true);
    expect(start.state).toEqual({
      kind: "unsupported",
      reason: "the AppImage's folder is read-only",
    });
    const events: Event[] = [
      { type: "toggled", enabled: true },
      { type: "check" },
      { type: "channel-changed" },
      { type: "toggled", enabled: false },
    ];
    expect(events.reduce(apply, start)).toBe(start);
  });

  it("start-up: the toggle off is disabled, on is idle", () => {
    expect(initial(null, false).state).toEqual({ kind: "disabled" });
    expect(initial(null, true).state).toEqual({ kind: "idle", checkedAt: null });
  });

  it("any but unsupported: the toggle turned off is disabled", () => {
    for (const state of [...Object.values(STATES), installError]) {
      const to = reached(state, { type: "toggled", enabled: false });
      expect(to.kind).toBe(state.kind === "unsupported" ? "unsupported" : "disabled");
    }
  });

  it("disabled: the toggle turned on is idle, keeping the last check's time", () => {
    expect(reached(STATES.disabled, { type: "toggled", enabled: true })).toEqual({
      kind: "idle",
      checkedAt: at,
    });
  });

  it("idle: the timer, or Check now, is checking", () => {
    expect(reached(STATES.idle, { type: "check" })).toEqual({ kind: "checking" });
  });

  it("checking: no newer version is idle, with the time of the answer", () => {
    expect(reached(STATES.checking, { type: "checked", at: later, version: null })).toEqual({
      kind: "idle",
      checkedAt: later,
    });
  });

  it("checking: a failed check is idle, with the last answered check's time", () => {
    expect(reached(STATES.checking, { type: "check-failed" })).toEqual({
      kind: "idle",
      checkedAt: at,
    });
  });

  it("checking: a newer version is available", () => {
    expect(reached(STATES.checking, { type: "checked", at: later, version: v })).toEqual({
      kind: "available",
      version: v,
    });
  });

  it("available: the download starts at once", () => {
    expect(reached(STATES.available, { type: "download-started" })).toEqual({
      kind: "downloading",
      version: v,
      percent: 0,
    });
  });

  it("downloading: progress moves the percentage, within 0 to 100", () => {
    expect(reached(STATES.downloading, { type: "progress", percent: 73 })).toMatchObject({
      percent: 73,
    });
    expect(reached(STATES.downloading, { type: "progress", percent: 140 })).toMatchObject({
      percent: 100,
    });
  });

  it("downloading: the file whole with its sha512 matched is ready", () => {
    expect(reached(STATES.downloading, { type: "downloaded" })).toEqual({
      kind: "ready",
      version: v,
    });
  });

  it("downloading: a failed download or a wrong sha512 is an error at the download", () => {
    expect(reached(STATES.downloading, { type: "download-failed", message: "damaged" })).toEqual({
      kind: "error",
      version: v,
      stage: "download",
      message: "damaged",
    });
  });

  it("ready: Restart to update while a run is going stays ready", () => {
    expect(reached(STATES.ready, { type: "restart-busy" })).toEqual(STATES.ready);
  });

  it("ready: Restart to update is installing", () => {
    expect(reached(STATES.ready, { type: "restart" })).toEqual({ kind: "installing", version: v });
  });

  it("installing: a dismissed password dialog is ready again", () => {
    expect(reached(STATES.installing, { type: "install-cancelled" })).toEqual(STATES.ready);
  });

  it("installing: a failed install is an error at the install", () => {
    expect(reached(STATES.installing, { type: "install-failed", message: "apt-get" })).toEqual({
      kind: "error",
      version: v,
      stage: "install",
      message: "apt-get",
    });
  });

  it("installing: a release page is carried to the error, and dropped by Retry", () => {
    const page = "https://github.com/anydagorg/morecode/releases/tag/v0.2.1";
    const error = reached(STATES.installing, {
      type: "install-failed",
      message: "Could not get permission to install",
      releasePage: page,
    });
    expect(error).toEqual({
      kind: "error",
      version: v,
      stage: "install",
      message: "Could not get permission to install",
      releasePage: page,
    });
    expect(reached(error, { type: "retry" })).toEqual(STATES.ready);
  });

  it("installing: a successful install relaunches the app, which leaves the state alone", () => {
    // The app quits: no event follows.
    expect(reached(STATES.installing, { type: "check" })).toEqual(STATES.installing);
  });

  it("error at the download: Retry, or the next timer, is checking", () => {
    expect(reached(STATES.error, { type: "retry" })).toEqual({ kind: "checking" });
    expect(reached(STATES.error, { type: "check" })).toEqual({ kind: "checking" });
  });

  it("error at the install: Retry is ready", () => {
    expect(reached(installError, { type: "retry" })).toEqual(STATES.ready);
    expect(reached(installError, { type: "check" })).toEqual(installError);
  });

  it("checking to error: a channel change is idle", () => {
    const underWay = ["checking", "available", "downloading", "ready", "installing", "error"];
    for (const state of Object.values(STATES)) {
      const to = reached(state, { type: "channel-changed" });
      if (underWay.includes(state.kind)) expect(to).toEqual({ kind: "idle", checkedAt: at });
      else expect(to).toBe(state);
    }
  });
});

/** Every change the table allows: `from|event` to the kinds it may reach. */
const ALLOWED: Record<string, readonly UpdateState["kind"][]> = {
  "idle|check": ["checking"],
  "checking|checked": ["idle", "available"],
  "checking|check-failed": ["idle"],
  "available|download-started": ["downloading"],
  "downloading|progress": ["downloading"],
  "downloading|downloaded": ["ready"],
  "downloading|download-failed": ["error"],
  "ready|restart": ["installing"],
  "installing|install-cancelled": ["ready"],
  "installing|install-failed": ["error"],
  "error|retry": ["checking", "ready"],
  "error|check": ["checking"],
  "disabled|toggled": ["idle"],
};

const events: fc.Arbitrary<Event> = fc.oneof(
  fc.boolean().map((enabled): Event => ({ type: "toggled", enabled })),
  fc.constant<Event>({ type: "check" }),
  fc
    .option(fc.constantFrom("0.2.1", "0.3.0-nightly.20261220"), { nil: null })
    .map((version): Event => ({ type: "checked", at: later, version })),
  fc.constant<Event>({ type: "check-failed" }),
  fc.constant<Event>({ type: "download-started" }),
  fc.integer({ min: -10, max: 110 }).map((percent): Event => ({ type: "progress", percent })),
  fc.constant<Event>({ type: "downloaded" }),
  fc.constant<Event>({ type: "download-failed", message: "no" }),
  fc.constant<Event>({ type: "restart-busy" }),
  fc.constant<Event>({ type: "restart" }),
  fc.constant<Event>({ type: "install-cancelled" }),
  fc.constant<Event>({ type: "install-failed", message: "no" }),
  fc.constant<Event>({ type: "retry" }),
  fc.constant<Event>({ type: "channel-changed" }),
);

describe("any sequence of events", () => {
  it("leaves a state only by its transitions", () => {
    fc.assert(
      fc.property(
        fc.option(fc.constant("not an install"), { nil: null }),
        fc.boolean(),
        fc.array(events, { maxLength: 60 }),
        (unsupported, enabled, sequence) => {
          let now = initial(unsupported, enabled);
          for (const event of sequence) {
            const next = apply(now, event);
            const from = now.state.kind;
            const to = next.state.kind;
            if (from === "unsupported") expect(next).toBe(now);
            else if (event.type === "toggled" && !event.enabled) expect(to).toBe("disabled");
            else if (event.type === "channel-changed" && from !== to) expect(to).toBe("idle");
            else if (next.state !== now.state) {
              const allowed = ALLOWED[`${from}|${event.type}`] ?? [];
              expect(allowed, `${from} --${event.type}--> ${to}`).toContain(to);
            }
            // A failed check from `checking` always lands in `idle`, and shows nothing.
            if (from === "checking" && event.type === "check-failed") expect(to).toBe("idle");
            // `disabled` asks for nothing: only the toggle moves it.
            if (from === "disabled" && event.type !== "toggled") expect(next).toBe(now);
            // The time of the last check changes only with an answer.
            if (event.type !== "checked") expect(next.checkedAt).toBe(now.checkedAt);
            if (next.state.kind === "downloading") {
              expect(next.state.percent).toBeGreaterThanOrEqual(0);
              expect(next.state.percent).toBeLessThanOrEqual(100);
            }
            now = next;
          }
        },
      ),
    );
  });
});
