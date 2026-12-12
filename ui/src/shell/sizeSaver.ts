import { type Api, type Schemas, unwrap } from "../api/client";
import type { Sizes } from "../theme/sizes";

/** A wheel passes many sizes; the one it stops at is sent. */
export const SAVE_DELAY = 300;

/** Sends the sizes to the settings, one request at a time, the newest of each winning. */
export class SizeSaver {
  private waiting: Schemas["SettingsUpdate"] = {};
  private sending = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly api: Api,
    /** The server's message when it did not take a size, `null` once it did. */
    private readonly onResult: (error: string | null) => void,
  ) {}

  change({ code, app }: Partial<Sizes>): void {
    if (code !== undefined) this.waiting.code_size_px = code;
    if (app !== undefined) this.waiting.app_text_percent = app;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), SAVE_DELAY);
  }

  /** Sends what is waiting now. `keepalive` lets the request outlive a closing page. */
  async flush(keepalive = false): Promise<void> {
    clearTimeout(this.timer);
    if (this.sending || Object.keys(this.waiting).length === 0) return;
    const body = this.waiting;
    this.waiting = {};
    this.sending = true;
    let taken = false;
    try {
      unwrap(await this.api.client.PATCH("/api/settings", { body, keepalive }));
      taken = true;
      this.onResult(null);
    } catch (error) {
      // It goes again with the next change, or when the window is left.
      this.waiting = { ...body, ...this.waiting };
      this.onResult(error instanceof Error ? error.message : String(error));
    }
    this.sending = false;
    // Changed while the request was under way.
    if (taken) await this.flush();
  }
}
