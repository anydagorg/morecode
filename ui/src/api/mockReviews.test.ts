import { expect, test } from "vitest";
import { createApi, unwrap } from "./client";
import { createMockApi } from "./mock";
import { mockReview } from "./mockReviews";

test("a due problem is started once, its code is kept, and what was opened sends it back to day 1", async () => {
  const mock = createMockApi();
  mock.data.reviews.set("two-sum", mockReview(-1));
  const { client } = createApi({ fetch: mock.fetch });
  const params = { path: { slug: "two-sum" } };
  await client.PUT("/api/drafts/{slug}", { params, body: { code: "half an idea" } });
  const { today } = unwrap(await client.GET("/api/reviews"));
  expect(today.map(({ problem, days }) => [problem.slug, days])).toEqual([["two-sum", -1]]);

  const started = unwrap(await client.POST("/api/reviews/{slug}/start", { params }));
  expect(started).toMatchObject({ started: true, not_run: 1, draft: { saved_at: null } });
  const again = unwrap(await client.POST("/api/reviews/{slug}/start", { params }));
  expect(again.started).toBe(false);
  const kept = unwrap(await client.GET("/api/not-run/{id}", { params: { path: { id: 1 } } }));
  expect(kept.code).toBe("half an idea");

  await client.POST("/api/reviews/{slug}/opened", { params, body: { what: "hint" } });
  await client.POST("/api/submissions", { body: { slug: "two-sum", code: "# right" } });
  const after = unwrap(await client.GET("/api/reviews/{slug}", { params }));
  expect(after).toMatchObject({ state: "coming", days: 1, step: 0, struggles: ["hint"] });
});

test("a clean review at day 30 masters the problem, and the list gives it among the mastered", async () => {
  const mock = createMockApi();
  mock.data.reviews.set("two-sum", mockReview(0, { step: 3 }));
  const { client } = createApi({ fetch: mock.fetch });
  const params = { path: { slug: "two-sum" } };
  const before = unwrap(await client.GET("/api/reviews/{slug}", { params }));
  expect(before).toMatchObject({ step: 3, if_passed: { kind: "mastered" }, mastered_on: null });

  await client.POST("/api/submissions", { body: { slug: "two-sum", code: "# right" } });
  const after = unwrap(await client.GET("/api/reviews/{slug}", { params }));
  expect(after).toMatchObject({ state: "finished", step: null, if_passed: null });
  expect(after.mastered_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const { today, coming, mastered } = unwrap(await client.GET("/api/reviews"));
  expect([today, coming]).toEqual([[], []]);
  expect(mastered.map(({ problem }) => problem.slug)).toEqual(["two-sum"]);
});
