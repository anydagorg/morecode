import { Timer as TimerIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { type Api, unwrap } from "../../api/client";
import { useApi } from "../../api/context";

/** How often the time is stored while it runs. */
export const STORE_EVERY = 10_000;
const TICK = 1000;
/** A longer gap between two ticks means the machine slept: it is not time spent here. */
const LONGEST_TICK = 5000;

/** The time spent on one problem. What the server has not taken yet is sent again later. */
export class Stopwatch {
  /** Seconds the server has. */
  stored = 0;
  private sending = 0;
  private unsent = 0;

  constructor(
    private readonly api: Api,
    private readonly slug: string,
  ) {}

  add(milliseconds: number): void {
    this.unsent += Math.min(Math.max(milliseconds, 0), LONGEST_TICK);
  }

  seconds(): number {
    return this.stored + this.sending + Math.floor(this.unsent / 1000);
  }

  async flush(keepalive = false): Promise<void> {
    const seconds = Math.floor(this.unsent / 1000);
    if (seconds === 0) return;
    this.unsent -= seconds * 1000;
    this.sending += seconds;
    try {
      const total = unwrap(
        await this.api.client.POST("/api/problems/{slug}/time", {
          params: { path: { slug: this.slug } },
          body: { seconds },
          keepalive,
        }),
      );
      this.stored = total.seconds;
    } catch {
      this.unsent += seconds * 1000;
    } finally {
      this.sending -= seconds;
    }
  }
}

const watches = new WeakMap<Api, Map<string, Stopwatch>>();

export function stopwatch(api: Api, slug: string): Stopwatch {
  let bySlug = watches.get(api);
  if (!bySlug) {
    bySlug = new Map();
    watches.set(api, bySlug);
  }
  let watch = bySlug.get(slug);
  if (!watch) {
    watch = new Stopwatch(api, slug);
    bySlug.set(slug, watch);
  }
  return watch;
}

export function formatTime(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const rest = `${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

/** Runs while the problem is open and the window can be seen. */
export function Timer({ slug }: { slug: string }) {
  const api = useApi();
  const watch = stopwatch(api, slug);
  const [seconds, setSeconds] = useState(() => watch.seconds());

  useEffect(() => {
    let visible = document.visibilityState !== "hidden";
    let last = Date.now();
    let stored = Date.now();
    const count = () => {
      const now = Date.now();
      if (visible) watch.add(now - last);
      last = now;
      setSeconds(watch.seconds());
    };
    const tick = setInterval(() => {
      count();
      if (visible && Date.now() - stored >= STORE_EVERY) {
        stored = Date.now();
        void watch.flush();
      }
    }, TICK);
    const onVisibility = () => {
      count();
      visible = document.visibilityState !== "hidden";
      if (!visible) void watch.flush();
    };
    const onPageHide = () => {
      count();
      void watch.flush(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      count();
      void watch.flush();
    };
  }, [watch]);

  return (
    <span className="mc-ws-timer" role="timer" aria-label="Time spent on this problem">
      <TimerIcon aria-hidden="true" />
      {formatTime(seconds)}
    </span>
  );
}
