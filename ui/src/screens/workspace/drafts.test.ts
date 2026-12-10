import fc from "fast-check";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createApi } from "../../api/client";
import { createMockApi, json, refuse } from "../../api/mock";
import { DraftSaver, RETRY_DELAYS, SAVE_DELAY } from "./drafts";

const SLUG = "two-sum";
const STARTER = "starter";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** A server that answers after a while, and can be down. */
function server() {
  const mock = createMockApi();
  const state = { down: false, latency: 100, inFlight: 0, most: 0, clock: 0 };
  const slow =
    (apply: (request: Request) => Promise<Response> | Response) => async (request: Request) => {
      state.inFlight += 1;
      state.most = Math.max(state.most, state.inFlight);
      await new Promise((resolve) => setTimeout(resolve, state.latency));
      state.inFlight -= 1;
      if (state.down) return refuse(503, "server_unreachable", "down");
      return apply(request);
    };
  mock.on(
    "PUT /api/drafts/{slug}",
    slow(async (request) => {
      const { code } = (await request.json()) as { code: string };
      state.clock += 1;
      mock.data.drafts.set(SLUG, { code, saved_at: state.clock });
      return json(mock.data.drafts.get(SLUG));
    }),
  );
  mock.on(
    "DELETE /api/drafts/{slug}",
    slow(() => {
      mock.data.drafts.delete(SLUG);
      return json({ code: STARTER, saved_at: null });
    }),
  );
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  return { mock, api, state };
}

type Step =
  | { readonly do: "type"; readonly code: string }
  | { readonly do: "reset" | "flush" | "fail" | "recover" }
  | { readonly do: "wait"; readonly ms: number };

const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ do: fc.constant("type" as const), code: fc.string() }) },
  fc.record({ do: fc.constantFrom("reset" as const, "flush" as const) }),
  fc.record({ do: fc.constantFrom("fail" as const, "recover" as const) }),
  {
    weight: 3,
    arbitrary: fc.record({ do: fc.constant("wait" as const), ms: fc.nat({ max: 3000 }) }),
  },
);

test("whatever is typed, reset or lost, the server ends with the last code", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 30 }), async (steps) => {
      localStorage.clear();
      const { mock, api, state } = server();
      const saver = new DraftSaver(api, SLUG);
      /** What the editor shows; `null` is the starter code with no draft. */
      let shown: string | null = null;
      for (const next of steps) {
        if (next.do === "type") {
          shown = next.code;
          saver.edit(next.code);
        } else if (next.do === "reset") {
          shown = null;
          saver.reset();
        } else if (next.do === "flush") void saver.flush();
        else if (next.do === "wait") await vi.advanceTimersByTimeAsync(next.ms);
        else state.down = next.do === "fail";
        // What the server does not have is never forgotten.
        if (saver.snapshot().status === "saved") {
          expect(mock.data.drafts.get(SLUG)?.code ?? null).toBe(shown);
        }
      }
      state.down = false;
      await vi.advanceTimersByTimeAsync(3 * (RETRY_DELAYS.at(-1) as number));
      expect(saver.snapshot().status).toBe("saved");
      expect(mock.data.drafts.get(SLUG)?.code ?? null).toBe(shown);
      expect(state.most).toBeLessThanOrEqual(1);
    }),
  );
});

test("waits for the typing to stop before sending", async () => {
  const { mock, api } = server();
  const saver = new DraftSaver(api, SLUG);
  for (const code of ["a", "ab", "abc"]) {
    saver.edit(code);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY - 1);
  }
  expect(mock.requests).toEqual([]);
  await vi.advanceTimersByTimeAsync(500);
  expect(mock.requests).toEqual(["PUT /api/drafts/two-sum"]);
  expect(mock.data.drafts.get(SLUG)?.code).toBe("abc");
});

test("backs off while the server is down", async () => {
  const { mock, api, state } = server();
  state.down = true;
  const saver = new DraftSaver(api, SLUG);
  saver.edit("a");
  await vi.advanceTimersByTimeAsync(60_000);
  // Half a second, then 1, 2, 4 and 8 s apart.
  expect(mock.requests.length).toBeGreaterThanOrEqual(9);
  expect(mock.requests.length).toBeLessThanOrEqual(12);
  expect(saver.snapshot()).toEqual({ status: "failed", error: "down" });
});

test("does not repeat a refusal until the code changes", async () => {
  const { mock, api } = server();
  mock.on("PUT /api/drafts/{slug}", () => refuse(413, "too_large", "Too large"));
  const saver = new DraftSaver(api, SLUG);
  saver.edit("a");
  await vi.advanceTimersByTimeAsync(60_000);
  expect(mock.requests).toHaveLength(1);
  saver.edit("b");
  await vi.advanceTimersByTimeAsync(60_000);
  expect(mock.requests).toHaveLength(2);
});

test("gives up on a request with no answer, and sends again", async () => {
  const { mock, api } = server();
  mock.on(
    "PUT /api/drafts/{slug}",
    (request) =>
      new Promise((_, fail) => {
        request.signal.addEventListener("abort", () => fail(request.signal.reason));
      }),
  );
  const saver = new DraftSaver(api, SLUG);
  saver.edit("a");
  await vi.advanceTimersByTimeAsync(20_000);
  expect(mock.requests.length).toBeGreaterThanOrEqual(2);
  expect(saver.snapshot().status).toBe("failed");
});

test("restores code the server took without us hearing, with what was typed after", async () => {
  const first = server();
  const saver = new DraftSaver(first.api, SLUG);
  saver.open({ code: STARTER, saved_at: null }, STARTER);
  saver.edit("a");
  // The window closes while "a" is on its way: the server stores it, nothing hears the answer.
  await vi.advanceTimersByTimeAsync(SAVE_DELAY + 1);
  saver.edit("ab");

  const next = new DraftSaver(server().api, SLUG);
  expect(next.open({ code: "a", saved_at: 7 }, STARTER)).toBe("ab");
});
