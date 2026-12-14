/*
 * One Run or Submit of a problem, followed to its end. It is kept for as long as the page lives,
 * so leaving the problem neither stops the run nor loses what it answered.
 */
import { type Api, ApiError, type Schemas, unwrap } from "../../api/client";
import { MAX_SOLVE_SECONDS } from "../../solveTimer";
import { listeners, perProblem } from "./perProblem";

export type RunKind = "run" | "submit";
export type RunEvent = Schemas["RunEvent"];
export type CaseReport = Schemas["CaseEvent"];
export type Finished = Schemas["FinishedEvent"];

/** The timer's time a Submit carried, and the best the problem had before it. */
export interface Solve {
  readonly seconds: number;
  /** `null` when there was no earlier time; `undefined` when the best could not be read. */
  readonly previousBest?: number | null;
}

export interface RunState {
  readonly kind: RunKind;
  /**
   * `starting` until the server takes it, then as its events say. `refused`: it was never queued.
   * `lost`: its stream broke before `finished`; it may still be running.
   */
  readonly phase: "starting" | "queued" | "running" | "finished" | "lost" | "refused";
  /** Which of the page's runs of this problem this is, from 1. */
  readonly attempt: number;
  readonly id?: number;
  /** In the queue; 0 is next. */
  readonly position?: number;
  readonly total?: number;
  readonly skipped: readonly Schemas["SkippedCase"][];
  /** What a Submit that is compared with the reference has reached. */
  readonly step?: Schemas["RunStep"];
  /** In the order of the run. */
  readonly cases: readonly CaseReport[];
  readonly finished?: Finished;
  /** What a Submit sent as the timer's time, once it carried one. */
  readonly solve?: Solve;
  /** Why it is `refused` or `lost`, or why it could not be cancelled. */
  readonly error?: string;
}

export const busy = (run: RunState | null) =>
  run !== null && ["starting", "queued", "running"].includes(run.phase);

const STEPS: readonly Schemas["RunStep"][] = ["reference", "solution", "comparing"];

export function started(kind: RunKind, attempt: number): RunState {
  return { kind, attempt, phase: "starting", skipped: [], cases: [] };
}

/**
 * The state after `event`. Reading a stream again gives every event from the first, so an event
 * seen before changes nothing, and nothing follows `finished`.
 */
export function apply(run: RunState, event: RunEvent): RunState {
  if (run.phase === "finished") return run;
  switch (event.event) {
    case "queued":
      // Read again, the queue is history once the run has begun.
      if (run.cases.length > 0 || run.phase === "running") return run;
      return { ...run, phase: "queued", position: event.position };
    case "started":
      return { ...run, phase: "running", total: event.total };
    case "step": {
      const seen = run.step && STEPS.indexOf(run.step) >= STEPS.indexOf(event.step);
      return seen ? run : { ...run, phase: "running", step: event.step };
    }
    case "case": {
      const { event: _, ...report } = event;
      const cases = run.cases.filter(({ index }) => index !== report.index);
      cases.push(report);
      cases.sort((a, b) => a.index - b.index);
      return { ...run, phase: "running", cases };
    }
    case "finished": {
      const { event: _, ...finished } = event;
      return { ...run, phase: "finished", finished };
    }
    default:
      return run;
  }
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const solvedListeners = new WeakMap<Api, Set<(slug: string) => void>>();

/** Calls `listener` each time a Submit is accepted, whichever screen is open then. */
export function onSolved(api: Api, listener: (slug: string) => void): () => void {
  const all = solvedListeners.get(api) ?? new Set();
  solvedListeners.set(api, all.add(listener));
  return () => {
    all.delete(listener);
  };
}

export class RunSession {
  private state: RunState | null = null;
  private attempts = 0;
  private cancelled = false;
  private readonly changes = listeners();

  constructor(
    private readonly api: Api,
    private readonly slug: string,
  ) {}

  readonly subscribe = (listener: () => void) => this.changes.subscribe(listener);
  readonly snapshot = () => this.state;

  /** Runs or submits `code`. Nothing happens while another run of this problem is under way. */
  async start(kind: RunKind, code: string, elapsedSeconds?: number): Promise<void> {
    if (busy(this.state)) return;
    this.attempts += 1;
    const attempt = this.attempts;
    this.cancelled = false;
    this.set(started(kind, attempt));
    // A Submit carries the timer's time, and reads the best before the new one exists, so the
    // result can say "it was 18:08" or "your best is 12:30".
    const seconds =
      kind === "submit" && elapsedSeconds !== undefined && elapsedSeconds > 0
        ? Math.min(elapsedSeconds, MAX_SOLVE_SECONDS)
        : undefined;
    if (seconds !== undefined) {
      let previousBest: number | null | undefined;
      try {
        const found = unwrap(
          await this.api.client.GET("/api/problems/{slug}/solve-times", {
            params: { path: { slug: this.slug } },
          }),
        );
        previousBest = found.best?.seconds ?? null;
      } catch {
        previousBest = undefined;
      }
      this.update(attempt, (run) => ({ ...run, solve: { seconds, previousBest } }));
    }
    try {
      const body: Schemas["NewRun"] = { slug: this.slug, code };
      if (seconds !== undefined) body.elapsed_seconds = seconds;
      const queued = unwrap(
        kind === "run"
          ? await this.api.client.POST("/api/runs", { body })
          : await this.api.client.POST("/api/submissions", { body }),
      );
      this.update(attempt, (run) => ({
        ...run,
        id: queued.id,
        total: queued.total,
        skipped: queued.skipped,
        phase: "queued",
      }));
    } catch (error) {
      this.update(attempt, (run) => ({ ...run, phase: "refused", error: message(error) }));
      return;
    }
    // Cancel was pressed while the run was still on its way to the server.
    if (this.cancelled) void this.cancel();
    await this.follow(attempt);
  }

  /** Reads the stream of a `lost` run again, from the first event. */
  async reconnect(): Promise<void> {
    const run = this.state;
    if (run?.phase !== "lost") return;
    this.set({ ...run, phase: "queued", position: undefined, error: undefined });
    await this.follow(run.attempt);
  }

  /** Asks the server to stop the run; its stream then ends with `finished`. */
  async cancel(): Promise<void> {
    const run = this.state;
    if (!run || run.phase === "finished" || run.phase === "refused") return;
    this.cancelled = true;
    if (run.id === undefined) return;
    try {
      const result = await this.api.client.DELETE("/api/runs/{id}", {
        params: { path: { id: run.id } },
      });
      // 409: it finished on its own first, and the stream says so.
      if (result.response.status !== 409) unwrap(result);
    } catch (error) {
      this.update(run.attempt, (now) => ({
        ...now,
        error: `Could not cancel: ${message(error)}`,
      }));
    }
  }

  private async follow(attempt: number): Promise<void> {
    const id = this.state?.id;
    if (id === undefined) return;
    try {
      await this.api.events(`/api/runs/${id}/events`, ({ data }) => {
        const event = JSON.parse(data) as RunEvent;
        this.update(attempt, (run) => apply(run, event));
      });
      this.lose(attempt, "The server closed the stream before the run ended.");
    } catch (error) {
      if (error instanceof ApiError && error.code === "unknown_run") {
        this.update(attempt, (run) => ({
          ...run,
          phase: "refused",
          error:
            "The server no longer has this run. If it finished, it is in Submissions; " +
            "otherwise run it again.",
        }));
      } else this.lose(attempt, message(error));
    }
  }

  private lose(attempt: number, why: string): void {
    this.update(attempt, (run) =>
      run.phase === "finished" ? run : { ...run, phase: "lost", error: why },
    );
  }

  /** Changes the run `attempt`, unless a newer one has taken its place. */
  private update(attempt: number, change: (run: RunState) => RunState): void {
    if (this.state?.attempt !== attempt) return;
    const next = change(this.state);
    if (next === this.state) return;
    this.set(next);
    // Nothing follows `finished`, so this is said once.
    if (next.kind === "submit" && next.finished?.verdict === "accepted") {
      for (const listener of solvedListeners.get(this.api) ?? []) listener(this.slug);
    }
  }

  private set(state: RunState): void {
    this.state = state;
    this.changes.notify();
  }
}

export const runSession = perProblem((api, slug) => new RunSession(api, slug));
