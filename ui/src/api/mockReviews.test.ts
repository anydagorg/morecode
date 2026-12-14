import { expect, test } from "vitest";
import { createApi, unwrap } from "./client";
import { createMockApi } from "./mock";
import { mockReview } from "./mockReviews";

test("a due problem is started once, its code is kept, and what was opened brings it back in 3 days", async () => {
  const mock = createMockApi();
  mock.data.reviews.set("two-sum", mockReview(-1, { step: 21 }));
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
  expect(after).toMatchObject({ state: "coming", days: 3, step: 3, struggles: ["hint"] });
});
