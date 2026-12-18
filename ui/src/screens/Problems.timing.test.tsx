import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";
import { cpuTime, hadCpuToSpare, limitFor } from "../test/budget";
import { thousand } from "../test/problems";

/*
 * The strict bound is the app's: a keystroke takes under 16 ms. Loaded, the bound is looser, as
 * `test/budget.ts` says: on an i5-8300H (4 cores) with two busy processes per CPU a keystroke took
 * 20 ms, and a regression that draws every row takes hundreds.
 */
const BUDGET = { spare: 16, busy: 40 };

async function keystrokes(blind: boolean) {
  const mock = createMockApi();
  mock.data.settings.blind = blind;
  mock.data.problems = thousand();
  const router = createMemoryRouter(routes, { initialEntries: ["/problems"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await screen.findByRole("table");
  const rows = () => document.querySelectorAll(".mc-row").length;
  expect(screen.getByRole("status").textContent).toMatch(/^1000 problems · /);
  expect(rows()).toBeLessThan(60);

  // Typing and erasing: lists that change entirely, and ones that barely do.
  const typed = ["m", "me", "med", "medi", "media", "median", "media", "medi", "med", "me", "m"];
  const keys = [...typed, "", "t", "tr", "tre", "tree", "tree ", "tree s", "tree ", "tree", ""];
  const box = screen.getByRole("searchbox", { name: "Search problems" });
  const times: number[] = [];
  const start = cpuTime();
  // The first round only warms the code up.
  for (const round of [0, 1, 2]) {
    for (const value of keys) {
      const before = performance.now();
      await act(async () => fireEvent.change(box, { target: { value } }));
      if (round > 0) times.push(performance.now() - before);
      expect(rows()).toBeLessThan(60);
    }
  }
  const spare = hadCpuToSpare(start, cpuTime());
  /*
   * Whatever else the machine is doing only ever adds time, so the lower quartile is what is closest
   * to the keystroke's own cost. jsdom and React's development build are slower than the app;
   * drawing all 1,000 rows would take hundreds of milliseconds.
   */
  const typical = times.sort((a, b) => a - b)[Math.floor(times.length / 4)] ?? Number.NaN;
  return { typical, spare };
}

test.each([
  ["shown", false],
  ["hidden", true],
])(
  "with 1,000 problems and topics %s, draws only the rows in view and a keystroke takes under 16 ms",
  async (_, blind) => {
    // As `test/budget.ts` says, one of three tries must be in budget: load comes and goes.
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      cleanup();
      const { typical, spare } = await keystrokes(blind);
      const limit = limitFor(BUDGET, spare);
      console.info(
        `keystroke over 1,000 problems: ${typical.toFixed(1)} ms (try ${attempt}, limit ${limit} ms, CPU to spare: ${spare})`,
      );
      if (typical < limit) return;
    }
    expect.fail("a keystroke took too long three times");
  },
);
