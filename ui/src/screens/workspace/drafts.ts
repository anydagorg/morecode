/*
 * The draft is saved behind the typing, and is never dropped: a save that fails is sent again until
 * the server takes it, also after the user has left the problem. A copy of what the server does not
 * have yet is kept in `localStorage`, for a window closed before it could be sent.
 */
import { type Api, ApiError, type Schemas, unwrap } from "../../api/client";

type Draft = Schemas["Draft"];

export interface SaveState {
  /** `failed` stays until a save succeeds, retries included. */
  readonly status: "saved" | "saving" | "failed";
  readonly error?: string;
}

/** Quiet time after a keystroke before the draft is sent. */
export const SAVE_DELAY = 500;
export const RETRY_DELAYS = [1000, 2000, 4000, 8000];
/** Where `localStorage` keeps what the server does not have yet, one key per problem. */
const BACKUP_PREFIX = "morecode.draft.";
/** A request with no answer is given up, so that the next one can go. */
const TIMEOUT = 15_000;

/** What the server has to be told: the code, or `null` to go back to the starter code. */
interface Change {
  readonly code: string | null;
  /**
   * The draft it replaces is kept first, as code that was never run, if it was (`keep_current`):
   * other code was put in the editor in its place.
   */
  readonly keep?: boolean;
}

interface Backup {
  readonly code: string;
  /** `saved_at` of the server's draft that the edits were made on. */
  readonly base: number | null;
  /** The code last sent: the server may have taken it without us hearing. */
  readonly sent: string | null;
}

export class DraftSaver {
  private change: Change | null = null;
  /** A change that must reach the server before `change`, which would otherwise replace it. */
  private before: Change | null = null;
  private base: number | null = null;
  private sent: string | null = null;
  private sending: Promise<void> | null = null;
  private inFlight: Change | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  /** While the server's data is replaced or cleared nothing is sent (`hold`). */
  private held = false;
  private state: SaveState = { status: "saved" };
  private latest = "";
  private readonly listeners = new Set<() => void>();
  private readonly key: string;

  constructor(
    private readonly api: Api,
    private readonly slug: string,
  ) {
    this.key = `${BACKUP_PREFIX}${slug}`;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly snapshot = () => this.state;

  /** The draft as the user has it now, saved or not. */
  readonly code = () => this.latest;

  /**
   * The code to open the editor with, given what the server answered: edits it never got win over
   * its draft, unless that draft has changed since, by another client.
   */
  open(draft: Draft, starter: string): string {
    if (this.change) return this.show(this.change.code ?? starter);
    this.base = draft.saved_at;
    const backup = this.readBackup();
    if (
      backup &&
      backup.code !== draft.code &&
      (backup.base === draft.saved_at || backup.sent === draft.code)
    ) {
      this.edit(backup.code);
      return backup.code;
    }
    this.removeBackup();
    return this.show(draft.code);
  }

  /** Whether the server lacks some of the user's code: it is waiting, or on its way. */
  waiting(): boolean {
    return this.change !== null || this.before !== null;
  }

  /** The user's code is now this. */
  edit(code: string): void {
    if (this.change?.code === code) return void this.show(code);
    // Typed over code put back that the server does not have yet: the draft it replaces still goes.
    this.change = { code, keep: this.change?.keep === true && this.change !== this.inFlight };
    this.writeBackup();
    if (this.state.status === "saved") this.set({ status: "saving" });
    this.schedule(SAVE_DELAY);
    this.show(code);
  }

  /**
   * Older code is put in the editor in place of the draft, which the server keeps first if it was
   * never run. What the server does not have yet goes before it, so it is the one kept.
   */
  restore(code: string): void {
    if (this.change && this.change !== this.inFlight) this.before ??= this.change;
    this.change = { code, keep: true };
    this.writeBackup();
    if (this.state.status === "saved") this.set({ status: "saving" });
    this.show(code);
    void this.flush();
  }

  /** Back to the starter code, `starter`. */
  reset(starter = ""): void {
    this.show(starter);
    this.change = { code: null };
    this.before = null;
    this.removeBackup();
    if (this.state.status === "saved") this.set({ status: "saving" });
    void this.flush();
  }

  /**
   * Stops sending, and resolves once the request on its way has ended: from then on the server's
   * data can be replaced without a save of the old draft landing after it. What is waiting stays,
   * for `release` (the replacing failed) or `discard` (it did not).
   */
  hold(): Promise<void> {
    this.held = true;
    clearTimeout(this.timer);
    this.timer = undefined;
    return this.settled();
  }

  /** Sends again what is waiting, after a `hold` that the server's data did not change under. */
  release(): void {
    if (!this.held) return;
    this.held = false;
    if (this.waiting()) this.schedule(0);
  }

  /**
   * Forgets everything that was waiting, and the copy of it in storage: the server's data has been
   * replaced, and an old draft sent now would put itself back. Ends the `hold`.
   */
  discard(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.change = null;
    this.before = null;
    this.base = null;
    this.sent = null;
    this.failures = 0;
    this.held = false;
    this.removeBackup();
    this.set({ status: "saved" });
  }

  /** Sends what is waiting now. `keepalive` lets the request outlive a closing page. */
  flush(keepalive = false): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const next = this.before ?? this.change;
    if (!this.held && !this.sending && next) {
      this.inFlight = next;
      this.sending = this.send(next, keepalive);
    }
    return this.settled();
  }

  /**
   * Sends everything that is waiting, one request after another; `true` once the server has it all.
   * A failure stops here, and is sent again later as any other.
   */
  async sendAll(): Promise<boolean> {
    // Each round sends one change; a few are enough for what can be waiting.
    for (let round = 0; round < 4 && this.waiting(); round += 1) {
      await this.flush();
      if (this.state.status === "failed") return false;
    }
    return !this.waiting();
  }

  /** Resolves when no request is in flight, whether or not it succeeded. */
  settled(): Promise<void> {
    return this.sending ?? Promise.resolve();
  }

  private schedule(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  private async send(change: Change, keepalive: boolean): Promise<void> {
    const params = { path: { slug: this.slug } };
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(new Error("The server did not answer")), TIMEOUT);
    if (change.code !== null) {
      this.sent = change.code;
      this.writeBackup();
    }
    try {
      const options = { params, signal: abort.signal, keepalive };
      const draft = unwrap(
        change.code === null
          ? await this.api.client.DELETE("/api/drafts/{slug}", options)
          : await this.api.client.PUT("/api/drafts/{slug}", {
              ...options,
              body: { code: change.code, ...(change.keep && { keep_current: true }) },
            }),
      );
      this.failures = 0;
      this.base = draft.saved_at;
      if (this.before === change) {
        // What was waiting is in; what replaces it goes at once.
        this.before = null;
        this.schedule(0);
      } else if (this.change === change) {
        this.change = null;
        this.removeBackup();
        clearTimeout(this.timer);
        this.set({ status: "saved" });
      } else {
        // Typed while it was on its way.
        this.writeBackup();
        this.set({ status: "saving" });
        if (this.timer === undefined) this.schedule(SAVE_DELAY);
      }
    } catch (error) {
      // Code put back in the meantime must not take the place of this, which the server lacks.
      if (this.change !== change && this.change?.keep && this.before === null) this.before = change;
      this.set({ status: "failed", error: error instanceof Error ? error.message : String(error) });
      // A refusal of this code would be refused again; the next edit tries anew.
      if (retriable(error) || this.change !== change || this.before !== null) {
        const delay = RETRY_DELAYS[Math.min(this.failures, RETRY_DELAYS.length - 1)] as number;
        this.failures += 1;
        this.schedule(delay);
      }
    } finally {
      clearTimeout(timeout);
      this.sending = null;
      this.inFlight = null;
    }
  }

  private set(state: SaveState): void {
    if (state.status === this.state.status && state.error === this.state.error) return;
    this.state = state;
    this.notify();
  }

  private show(code: string): string {
    if (code !== this.latest) {
      this.latest = code;
      this.notify();
    }
    return code;
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  private readBackup(): Backup | null {
    try {
      const value = JSON.parse(localStorage.getItem(this.key) ?? "null") as Backup | null;
      return typeof value?.code === "string" ? value : null;
    } catch {
      return null;
    }
  }

  private writeBackup(): void {
    const code = this.change?.code;
    if (code == null) return;
    try {
      const backup: Backup = { code, base: this.base, sent: this.sent };
      localStorage.setItem(this.key, JSON.stringify(backup));
    } catch {
      // Storage blocked or full: the copy in memory is still sent.
    }
  }

  private removeBackup(): void {
    try {
      localStorage.removeItem(this.key);
    } catch {
      // Nothing was kept.
    }
  }
}

function retriable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  // 401: a restarted server has a new token, which the desktop shell picks up.
  return error.status >= 500 || [401, 408, 429].includes(error.status);
}

const savers = new WeakMap<Api, Map<string, DraftSaver>>();

/**
 * Before the server's data is replaced or cleared: no saver sends anything, and the requests on
 * their way have ended. Returns what undoes it, for when the data was not replaced after all.
 */
export async function holdDrafts(api: Api): Promise<() => void> {
  const all = [...(savers.get(api)?.values() ?? [])];
  await Promise.all(all.map((saver) => saver.hold()));
  return () => {
    for (const saver of all) saver.release();
  };
}

/**
 * After the server's data was replaced or cleared: every saver forgets what it was to send, and
 * the copies in storage go, also those of problems no saver exists for yet (a window closed on
 * unsent code).
 */
export function discardDrafts(api: Api): void {
  for (const saver of savers.get(api)?.values() ?? []) saver.discard();
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(BACKUP_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Storage blocked: there is no copy.
  }
}

/** One saver per problem for as long as the page lives, whether or not it is on screen. */
export function draftSaver(api: Api, slug: string): DraftSaver {
  let bySlug = savers.get(api);
  if (!bySlug) {
    bySlug = new Map();
    savers.set(api, bySlug);
  }
  let saver = bySlug.get(slug);
  if (!saver) {
    saver = new DraftSaver(api, slug);
    bySlug.set(slug, saver);
  }
  return saver;
}
