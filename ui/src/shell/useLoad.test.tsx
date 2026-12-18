import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useLoad } from "./useLoad";

function deferred() {
  let resolve!: (value: string) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { load: () => promise, resolve, reject };
}

test("goes from loading to ready, and drops the answer to an old load", async () => {
  const [old, next] = [deferred(), deferred()];
  const hook = renderHook(({ load }) => useLoad(load), { initialProps: { load: old.load } });
  expect(hook.result.current.status).toBe("loading");
  hook.rerender({ load: next.load });
  await act(async () => next.resolve("next"));
  await act(async () => old.resolve("old"));
  expect(hook.result.current).toMatchObject({ status: "ready", data: "next" });
});

test("reports a failure and loads again on reload", async () => {
  let calls = 0;
  const load = async () => {
    calls += 1;
    if (calls === 1) throw new Error("offline");
    return "back";
  };
  const hook = renderHook(() => useLoad(load));
  await act(async () => {});
  expect(hook.result.current).toMatchObject({ status: "error", error: { message: "offline" } });
  await act(async () => hook.result.current.reload());
  expect(hook.result.current).toMatchObject({ status: "ready", data: "back" });
});

test("refreshes behind what is shown, which a failure leaves there", async () => {
  let calls = 0;
  const load = async () => {
    calls += 1;
    if (calls === 2) throw new Error("offline");
    return `answer ${calls}`;
  };
  const hook = renderHook(() => useLoad(load));
  await act(async () => {});
  act(() => {
    void hook.result.current.refresh();
  });
  expect(hook.result.current).toMatchObject({ status: "ready", data: "answer 1" });
  await act(async () => {});
  expect(hook.result.current).toMatchObject({ status: "ready", data: "answer 1" });
  // Not awaited inside `act`: the load it waits for starts once `act` has flushed.
  act(() => {
    void hook.result.current.refresh();
  });
  await act(async () => {});
  expect(hook.result.current).toMatchObject({ status: "ready", data: "answer 3" });
});

test("a refresh settles once its load has, failed or not", async () => {
  const answers = [deferred(), deferred(), deferred()];
  let calls = 0;
  const load = () => answers[calls++]?.load() ?? Promise.reject(new Error("too many"));
  const hook = renderHook(() => useLoad(load));
  await act(async () => answers[0]?.resolve("first"));
  let settled = 0;
  act(() => {
    void hook.result.current.refresh().then(() => (settled += 1));
  });
  await act(async () => {});
  expect(settled).toBe(0);
  await act(async () => answers[1]?.reject(new Error("offline")));
  expect(settled).toBe(1);
  expect(hook.result.current).toMatchObject({ status: "ready", data: "first" });
  act(() => {
    void hook.result.current.refresh().then(() => (settled += 1));
  });
  await act(async () => answers[2]?.resolve("third"));
  expect(settled).toBe(2);
  expect(hook.result.current).toMatchObject({ status: "ready", data: "third" });
});
