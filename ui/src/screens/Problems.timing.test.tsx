import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";
import { thousand } from "../test/problems";

test.each([
  ["shown", false],
  ["hidden", true],
])(
  "with 1,000 problems and topics %s, draws only the rows in view and a keystroke takes under 16 ms",
  async (_, blind) => {
    const mock = createMockApi();
    mock.data.settings.blind = blind;
    mock.data.problems = thousand();
    const router = createMemoryRouter(routes, { initialEntries: ["/problems"] });
    render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
    await screen.findByRole("table");
    const rows = () => document.querySelectorAll(".mc-row").length;
    expect(screen.getByText("1000 of 1000 problems")).toBeTruthy();
    expect(rows()).toBeLessThan(60);

    // Typing and erasing: lists that change entirely, and ones that barely do.
    const typed = ["m", "me", "med", "medi", "media", "median", "media", "medi", "med", "me", "m"];
    const keys = [...typed, "", "t", "tr", "tre", "tree", "tree ", "tree s", "tree ", "tree", ""];
    const box = screen.getByRole("searchbox", { name: "Search problems" });
    const times: number[] = [];
    // The first round only warms the code up.
    for (const round of [0, 1, 2]) {
      for (const value of keys) {
        const before = performance.now();
        await act(async () => fireEvent.change(box, { target: { value } }));
        if (round > 0) times.push(performance.now() - before);
        expect(rows()).toBeLessThan(60);
      }
    }
    /*
     * Whatever else the machine is doing only ever adds time, so the lower quartile is what is closest
     * to the keystroke's own cost. jsdom and React's development build are slower than the app;
     * drawing all 1,000 rows would take hundreds of milliseconds.
     */
    const typical = times.sort((a, b) => a - b)[Math.floor(times.length / 4)] ?? Number.NaN;
    console.info(`keystroke over 1,000 problems: ${typical.toFixed(1)} ms`);
    expect(typical).toBeLessThan(16);
  },
);
