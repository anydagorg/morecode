import { act, renderHook } from "@testing-library/react";
import fc from "fast-check";
import { expect, test } from "vitest";
import { createApi } from "../../api/client";
import { createMockApi, json, refuse } from "../../api/mock";
import { useStars } from "./useStars";

/* The life of a star: shown, sent, then confirmed or taken back. */
test("whatever is clicked and refused, the screen ends up showing what the server keeps", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }), async (accepted) => {
      const mock = createMockApi();
      const problem = mock.data.problems[0];
      if (!problem) throw new Error("the mock has no problem");
      const before = { ...problem };
      const outcomes = [...accepted];
      const answer = (starred: boolean) => () => {
        if (!outcomes.shift()) return refuse(500, "internal_error", "no");
        problem.starred = starred;
        return json({ slug: problem.slug, starred });
      };
      mock.on("PUT /api/stars/{slug}", answer(true));
      mock.on("DELETE /api/stars/{slug}", answer(false));
      const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
      const { result, unmount } = renderHook(() => useStars(api));
      const shown = () => result.current.stars.get(problem.slug) ?? before.starred;

      // Clicks come faster than answers.
      for (const _ of accepted) {
        const starred = shown();
        act(() => result.current.toggle({ ...before, starred }));
        expect(shown()).toBe(!starred);
      }
      await act(async () => {
        while (outcomes.length > 0) await new Promise((done) => setTimeout(done));
        await new Promise((done) => setTimeout(done));
      });

      expect(shown()).toBe(problem.starred);
      expect(result.current.error === undefined).toBe(accepted.at(-1));
      unmount();
    }),
    { numRuns: 50 },
  );
});
