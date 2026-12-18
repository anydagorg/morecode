import { cleanup, render, screen } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";
import {
  REVIEW_DAYS,
  ReviewStep,
  type ReviewStepNumber,
  segments,
  stepLabel,
  stepName,
} from "./ReviewStep";
import { STATUS_NAMES, type Status, StatusDot } from "./StatusDot";

afterEach(cleanup);

describe("the status dot", () => {
  test.each([
    ["done", "Done"],
    ["progress", "In progress"],
    ["todo", "Not started"],
  ] as const)("%s is named %s", (status, name) => {
    render(<StatusDot status={status} />);
    const dot = screen.getByRole("img", { name });
    expect(dot.dataset.status).toBe(status);
    expect(dot.classList.contains("mc-dot-numbered")).toBe(false);
  });

  test("draws a tick only when done", () => {
    const { container } = render(
      <>
        <StatusDot status="done" />
        <StatusDot status="progress" />
        <StatusDot status="todo" />
      </>,
    );
    expect(container.querySelectorAll(".mc-dot-tick")).toHaveLength(1);
    expect(screen.getByRole("img", { name: "Done" }).querySelector(".mc-dot-tick")).not.toBeNull();
  });

  test("with a number is the larger dot, the number in it and the state its name", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<Status>("done", "progress", "todo"),
        fc.integer({ min: 1, max: 99 }),
        (status, number) => {
          const { unmount } = render(<StatusDot status={status} number={number} />);
          const dot = screen.getByRole("img", { name: STATUS_NAMES[status] });
          expect(dot.classList.contains("mc-dot-numbered")).toBe(true);
          expect(dot.textContent).toBe(String(number));
          expect(dot.querySelector(".mc-dot-tick")).toBeNull();
          unmount();
        },
      ),
      { numRuns: 20 },
    );
  });
});

describe("the review step", () => {
  const steps: readonly ReviewStepNumber[] = [1, 2, 3, 4];

  test("names the step in words", () => {
    expect(steps.map(stepLabel)).toEqual([
      "Day 1 review, step 1 of 4",
      "Day 3 review, step 2 of 4",
      "Day 7 review, step 3 of 4",
      "Day 30 review, step 4 of 4",
    ]);
    expect(REVIEW_DAYS).toEqual([1, 3, 7, 30]);
  });

  test("has the steps before done, its own current and the rest to come", () => {
    fc.assert(
      fc.property(fc.constantFrom(...steps), (step) => {
        const drawn = segments(step);
        expect(drawn).toHaveLength(4);
        expect(drawn.filter((one) => one === "current")).toHaveLength(1);
        expect(drawn.indexOf("current")).toBe(step - 1);
        expect(drawn.slice(0, step - 1).every((one) => one === "done")).toBe(true);
        expect(drawn.slice(step).every((one) => one === "future")).toBe(true);
      }),
    );
  });

  test("shows the four segments and the name, with one accessible name", () => {
    render(<ReviewStep step={2} />);
    const step = screen.getByRole("img", { name: "Day 3 review, step 2 of 4" });
    const bars = [...step.querySelectorAll<HTMLElement>(".mc-step-bar")];
    expect(bars.map((bar) => bar.dataset.segment)).toEqual(["done", "current", "future", "future"]);
    expect(step.textContent).toBe(stepName(2));
  });
});
