import { expect, test } from "vitest";
import { ApiError, createApi, unwrap } from "./client";
import { createMockApi, eventStream, json, refuse } from "./mock";

function connect(mock = createMockApi()) {
  return { mock, api: createApi({ baseUrl: "http://mock/", fetch: mock.fetch }) };
}

test("reads the typed routes", async () => {
  const { api, mock } = connect();
  expect(unwrap(await api.client.GET("/api/problems"))).toMatchObject(mock.data.problems);
  expect(unwrap(await api.client.GET("/api/settings"))).toEqual(mock.data.settings);
  const stats = unwrap(await api.client.GET("/api/stats"));
  expect(stats.total).toBe(mock.data.problems.length);
  expect(stats.weeks).toHaveLength(12);
});

test("turns a refusal into an ApiError with the server's code and message", async () => {
  const { api, mock } = connect();
  mock.on("GET /api/settings", () => refuse(422, "too_many", "This machine has 8 cores"));
  const failure = await api.client
    .GET("/api/settings")
    .then(unwrap)
    .catch((e: unknown) => e);
  expect(failure).toBeInstanceOf(ApiError);
  expect(failure).toMatchObject({ status: 422, code: "too_many", message: /8 cores/ });
});

test("follows an event stream", async () => {
  const { api, mock } = connect();
  mock.on("GET /api/runs/{id}/events", (_, { id }) =>
    eventStream([
      { event: "case", data: { run: id } },
      { event: "finished", data: {} },
    ]),
  );
  const seen: [string, unknown][] = [];
  await api.events("/api/runs/a%20b/events", (e) => seen.push([e.event, JSON.parse(e.data)]));
  expect(seen).toEqual([
    ["case", { run: "a b" }],
    ["finished", {}],
  ]);
});

test("rejects a stream the server refuses, but not one the caller gave up on", async () => {
  const { api, mock } = connect();
  await expect(api.events("/api/runs/1/events", () => {})).rejects.toMatchObject({ status: 404 });
  mock.on("GET /api/runs/{id}/events", () => json({}));
  await api.events("/api/runs/1/events", () => {}, AbortSignal.abort());
});
