/**
 * The life of the app's connection to its server:
 *
 *   connecting ──> connected ──(the server is lost)──> connecting (again)
 *       │                                                  │
 *       └──────────────> failed <──────────────────────────┘     failed ──(retry)──> connecting
 *
 * and `close` ends it from anywhere, stopping the server if the app started it.
 */
import type { Server, ServerInfo } from "./server.ts";

export type State =
  | { readonly kind: "idle" }
  | { readonly kind: "connecting"; readonly again: boolean }
  | { readonly kind: "connected"; readonly server: Server }
  | { readonly kind: "failed"; readonly message: string }
  | { readonly kind: "closed" };

export interface Dependencies {
  connect(): Promise<Server>;
  healthy(info: ServerInfo): Promise<boolean>;
  changed(state: State): void;
}

/** How many health checks in a row must go unanswered before a server counts as lost. */
export const MISSES = 3;

export class Connection {
  #state: State = { kind: "idle" };
  #pending: Promise<void> = Promise.resolve();
  #misses = 0;
  #checking = false;
  readonly #deps: Dependencies;

  constructor(deps: Dependencies) {
    this.#deps = deps;
  }

  get state(): State {
    return this.#state;
  }

  /** Where to send requests, while there is somewhere. */
  get server(): ServerInfo | null {
    return this.#state.kind === "connected" ? this.#state.server.info : null;
  }

  start(): void {
    if (this.#state.kind === "idle") this.#connect(false);
  }

  retry(): void {
    if (this.#state.kind === "failed") this.#connect(true);
  }

  /** One health check; a server that this app did not spawn is only noticed missing this way. */
  async check(): Promise<void> {
    const state = this.#state;
    if (state.kind !== "connected" || this.#checking) return;
    this.#checking = true;
    const answered = await this.#deps.healthy(state.server.info);
    this.#checking = false;
    if (this.#state !== state) return;
    this.#misses = answered ? 0 : this.#misses + 1;
    if (this.#misses >= MISSES) this.#lost(state.server);
  }

  async close(): Promise<void> {
    const state = this.#state;
    if (state.kind !== "closed") this.#set({ kind: "closed" });
    if (state.kind === "connected") this.#pending = state.server.stop();
    await this.#pending;
  }

  /** Asked again after every wait: `close` may have been called during it. */
  #closed(): boolean {
    return this.#state.kind === "closed";
  }

  #set(state: State): void {
    this.#state = state;
    this.#deps.changed(state);
  }

  #lost(server: Server): void {
    if (this.#state.kind !== "connected" || this.#state.server !== server) return;
    // A server of ours that hangs still holds the data directory, so it is stopped first.
    this.#connect(true, () => server.stop());
  }

  #connect(again: boolean, first: () => Promise<void> = async () => {}): void {
    this.#set({ kind: "connecting", again });
    this.#pending = (async () => {
      try {
        await first();
        if (this.#closed()) return;
        const server = await this.#deps.connect();
        // The app was closed while the server was starting.
        if (this.#closed()) return await server.stop();
        this.#misses = 0;
        this.#set({ kind: "connected", server });
        server.onExit(() => this.#lost(server));
      } catch (error) {
        if (this.#closed()) return;
        this.#set({
          kind: "failed",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    })();
  }
}
