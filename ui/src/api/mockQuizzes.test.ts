import { describe, expect, it } from "vitest";
import type { Schemas } from "./client";
import { createMockApi } from "./mock";

/** The right choice of each question of `choosing-a-cache`, as the sample pack has them. */
const RIGHT = [0, 1, 2, 0, 1, 2, 1, 0, 2, 1];
const wrong = (n: number) => RIGHT.map((right, at) => (at < n ? (right + 1) % 3 : right));

describe("the mock's quizzes", () => {
  it("score an attempt, keep the best and pass at 8 of 10", async () => {
    const { fetch } = createMockApi();
    const send = (path: string, body?: unknown) =>
      fetch(
        new Request(`http://mock${path}`, {
          method: body === undefined ? "GET" : "POST",
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
    const [listed] = (await (await send("/api/quizzes")).json()) as Schemas["QuizSummary"][];
    expect(listed).toMatchObject({ slug: "choosing-a-cache", question_count: 10, best: null });

    const quiz = (await (await send("/api/quizzes/choosing-a-cache")).json()) as Schemas["Quiz"];
    expect(quiz.questions).toHaveLength(10);
    expect(quiz.questions[0]).not.toHaveProperty("why");

    const take = async (answers: number[]) => {
      const answer = await send("/api/quizzes/choosing-a-cache/attempts", { answers });
      expect(answer.status).toBe(201);
      return (await answer.json()) as Schemas["QuizResult"];
    };
    const seven = await take(wrong(3));
    expect(seven.attempt).toMatchObject({ score: 7, passed: false });
    const eight = await take(wrong(2));
    expect(eight.attempt).toMatchObject({ score: 8, passed: true });
    expect(eight.new_best).toBe(true);
    const worse = await take(wrong(6));
    expect(worse.quiz).toMatchObject({ attempts: 3, passed: true, best: { score: 8 } });

    const refused = await send("/api/quizzes/choosing-a-cache/attempts", { answers: [0] });
    expect(refused.status).toBe(422);
  });
});
