/** What the shell's bridge says of a release, for the tests of the update's UI. */
import { act } from "@testing-library/react";
import { vi } from "vitest";
import type {
  CheckResult,
  DesktopBridge,
  RestartResult,
  UpdateRelease,
  UpdateState,
} from "../shell/desktop";

export const NOTES =
  "### Features\n\n- **ui:** an update card in the sidebar\n- **content:** lessons in parts";

/** A release as the shell finds it: 91 MB, published on 19 December 2026, with `NOTES`. */
export function release(version: string, extra: Partial<UpdateRelease> = {}): UpdateRelease {
  return {
    version,
    notes: NOTES,
    publishedAt: "2026-12-19T03:43:00Z",
    size: 91_000_000,
    page: `https://github.com/anydagorg/morecode/releases/tag/v${version}`,
    ...extra,
  };
}

/**
 * The shell's side of the bridge: it holds a state and tells whoever listens. `check` answers with
 * the state it holds unless told otherwise.
 */
export function fakeBridge(first: UpdateState, appVersion = "0.7.0") {
  const listeners = new Set<(state: UpdateState) => void>();
  let now = first;
  const updates = {
    state: vi.fn(() => Promise.resolve(now)),
    onState: vi.fn((listener: (state: UpdateState) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    }),
    check: vi.fn((): Promise<CheckResult> => Promise.resolve({ ok: true, state: now })),
    download: vi.fn(() => Promise.resolve()),
    retry: vi.fn(() => Promise.resolve()),
    restart: vi.fn((): Promise<RestartResult> => Promise.resolve({ ok: true })),
    settings: vi.fn(),
    setSettings: vi.fn(),
  };
  const bridge: DesktopBridge = {
    version: 4,
    appVersion,
    data: { saveBackup: vi.fn(async () => ({ ok: false as const, reason: "cancelled" as const })) },
    updates,
  };
  vi.stubGlobal("morecodeDesktop", bridge);
  const tell = (state: UpdateState) =>
    act(() => {
      now = state;
      for (const listener of listeners) listener(state);
    });
  return { bridge, updates, listeners, tell };
}
