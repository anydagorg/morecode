import { cleanup, render, screen } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";
import {
  REVIEW_DAYS,
  ReviewStep,
  type ReviewStepIndex,
  reviewStepOf,
  segments,
  stepLabel,
  stepName,
} from "./ReviewStep";
import { STATUS_OF, StatusDot } from "./StatusDot";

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
    // Topics have no number (B13): the dot is the same 16 px one everywhere.
    expect(dot.textContent).toBe("");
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

  // jsdom cannot measure pixels (P4): the tick sits at the dot's centre at every text size only
  // while its svg fills the dot and draws on a 16-unit grid, with no inner box on half pixels.
  test("draws the tick on a 16-unit grid, at the dot's full size", () => {
    render(<StatusDot status="done" />);
    const svg = screen.getByRole("img", { name: "Done" }).querySelector("svg");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 16 16");
    // The UI has no Node types: read the stylesheet the way `src/test/budget.ts` reads `/proc/stat`.
    interface NodeProcess {
      getBuiltinModule?: (
        id: "fs",
      ) => { readFileSync(path: string, encoding: "utf8"): string } | undefined;
    }
    const fs = (globalThis as { process?: NodeProcess }).process?.getBuiltinModule?.("fs");
    const css = fs?.readFileSync("src/components/indicators.css", "utf8") ?? "";
    const rule = /\.mc-dot-tick\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/width:\s*100%/);
    expect(rule).toMatch(/height:\s*100%/);
  });
});

describe("the review step", () => {
  // The API's `Review.step`: 0 is Day 1.
  const steps: readonly ReviewStepIndex[] = [0, 1, 2, 3];

  test("names the step in words, counted from 1", () => {
    expect(steps.map(stepLabel)).toEqual([
      "Day 1 review, step 1 of 4",
      "Day 3 review, step 2 of 4",
      "Day 7 review, step 3 of 4",
      "Day 30 review, step 4 of 4",
    ]);
    expect(steps.map(stepName)).toEqual(["Day 1", "Day 3", "Day 7", "Day 30"]);
    expect(REVIEW_DAYS).toEqual([1, 3, 7, 30]);
  });

  test("takes the API's step as it is, and none for anything else", () => {
    for (const step of steps) expect(reviewStepOf(step)).toBe(step);
    fc.assert(
      fc.property(
        fc.oneof(fc.integer(), fc.double(), fc.constant(null), fc.constant(undefined)),
        (step) => {
          const read = reviewStepOf(step);
          expect(read === null || steps.includes(read)).toBe(true);
          expect(read === null).toBe(!steps.some((one) => one === step));
        },
      ),
    );
  });

  test("has the steps before done, its own current and the rest to come", () => {
    fc.assert(
      fc.property(fc.constantFrom(...steps), (step) => {
        const drawn = segments(step);
        expect(drawn).toHaveLength(4);
        expect(drawn.filter((one) => one === "current")).toHaveLength(1);
        expect(drawn.indexOf("current")).toBe(step);
        expect(drawn.slice(0, step).every((one) => one === "done")).toBe(true);
        expect(drawn.slice(step + 1).every((one) => one === "future")).toBe(true);
      }),
    );
  });

  test("shows the four segments and the name, with one accessible name", () => {
    render(<ReviewStep step={1} />);
    const step = screen.getByRole("img", { name: "Day 3 review, step 2 of 4" });
    const bars = [...step.querySelectorAll<HTMLElement>(".mc-step-bar")];
    expect(bars.map((bar) => bar.dataset.segment)).toEqual(["done", "current", "future", "future"]);
    expect(step.textContent).toBe(stepName(1));
  });
});

test("each state of the server has its dot", () => {
  expect(STATUS_OF).toEqual({ done: "done", in_progress: "progress", not_started: "todo" });
});
