import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { App } from "../../App";
import { createApi } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { routes } from "../../routes";

const LONGEST = "Longest Substring Without Repeating Characters";
const SOLUTION =
  "class Solution:\n    def longestSubstring(self, s: str) -> int:\n        return len(s)\n";

afterEach(() => vi.useRealTimers());

const click = (element: Element) => act(async () => fireEvent.click(element));
const button = (name: string) => screen.getByRole("button", { name });
const timer = () => screen.getByRole("timer", { name: "Solve timer" }).textContent;

function view() {
  const editor = document.querySelector<HTMLElement>(".cm-editor");
  const found = editor && EditorView.findFromDOM(editor);
  if (!found) throw new Error("There is no editor");
  return found;
}

function write(text: string, userEvent = "input.type") {
  return act(async () =>
    view().dispatch({
      changes: { from: 0, to: view().state.doc.length, insert: text },
      userEvent,
    }),
  );
}

/** Lets the load effects, the editor and a mock route finish with the fake clock stopped. */
async function settle() {
  await act(async () => void (await vi.advanceTimersByTimeAsync(50)));
}

/** Runs `check` until it stops throwing, or once more to show what it says. */
async function until(check: () => void) {
  for (let i = 0; i < 100; i += 1) {
    try {
      check();
      return;
    } catch {
      await settle();
    }
  }
  check();
}

async function open(path = "/problems/longest-substring", mock = createMockApi()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  await until(() => expect(document.querySelector(".cm-editor")).not.toBeNull());
  expect(screen.getByRole("timer", { name: "Solve timer" })).toBeTruthy();
  return { mock, router };
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

test("opening a problem and waiting shows 00:00", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  await open();
  expect(timer()).toBe("00:00");
  await pass(60_000);
  expect(timer()).toBe("00:00");
  expect(button("Start the timer")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Reset the timer" })).toBeNull();
});

test("the controls have names, open from the keyboard, and close on Escape", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  await open();
  const options = button("Timer options");
  expect(options.getAttribute("aria-expanded")).toBe("false");
  options.focus();
  expect(document.activeElement).toBe(options);

  await click(options);
  expect(options.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("dialog", { name: "Timer options" })).toBeTruthy();
  const stopwatch = button("Stopwatch");
  const countdown = button("Countdown");
  expect(stopwatch.getAttribute("aria-pressed")).toBe("true");
  expect(countdown.getAttribute("aria-pressed")).toBe("false");
  await click(countdown);
  expect(countdown.getAttribute("aria-pressed")).toBe("true");
  expect(button("15 minutes")).toBeTruthy();
  expect(button("25 minutes")).toBeTruthy();
  expect(button("45 minutes")).toBeTruthy();
  const minutes = screen.getByRole<HTMLInputElement>("spinbutton", {
    name: "Countdown minutes",
  });
  expect(minutes.min).toBe("1");
  expect(minutes.max).toBe("600");
  expect(button("Start from 25:00")).toBeTruthy();

  await act(async () => void fireEvent.keyDown(document, { key: "Escape" }));
  expect(screen.queryByRole("dialog", { name: "Timer options" })).toBeNull();
  expect(document.activeElement).toBe(options);

  // A click elsewhere closes it too.
  await click(options);
  await act(async () => void fireEvent.pointerDown(document.body));
  expect(screen.queryByRole("dialog", { name: "Timer options" })).toBeNull();
});

test("starts, pauses, resumes and resets from the header", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  await open();
  await click(button("Start the timer"));
  expect(button("Pause the timer")).toBeTruthy();
  await pass(3_250);
  expect(timer()).toBe("00:03");
  expect(button("Reset the timer")).toBeTruthy();

  await click(button("Pause the timer"));
  await pass(5_000);
  expect(timer()).toBe("00:03");
  expect(button("Start the timer")).toBeTruthy();

  await click(button("Start the timer"));
  await pass(2_250);
  expect(timer()).toBe("00:05");
  await click(button("Reset the timer"));
  expect(timer()).toBe("00:00");
  expect(screen.queryByRole("button", { name: "Reset the timer" })).toBeNull();
});

test("a countdown that ends while hidden says so when the window is seen again", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  let hidden = false;
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockImplementation(() => (hidden ? "hidden" : "visible"));
  // Also when the test is cut short, or the page stays hidden for the tests after it.
  onTestFinished(() => visibility.mockRestore());
  const hide = async (value: boolean) => {
    hidden = value;
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  };

  await open();
  await click(button("Timer options"));
  await click(button("Countdown"));
  await click(button("15 minutes"));
  await click(button("Start from 15:00"));
  expect(timer()).toBe("15:00");
  expect(button("Pause the timer")).toBeTruthy();

  await pass(60_000);
  await hide(true);
  await pass(15 * 60_000);
  await hide(false);
  expect(timer()).toBe("00:00");
  expect(screen.getByText("Time's up: 15 minutes.")).toBeTruthy();
  expect(button("5 more minutes")).toBeTruthy();
  expect(button("Keep counting")).toBeTruthy();
  expect(
    within(document.querySelector(".mc-timer-notice") as HTMLElement).getByRole("button", {
      name: "Reset",
    }),
  ).toBeTruthy();

  await click(button("5 more minutes"));
  expect(timer()).toBe("05:00");
  expect(button("Pause the timer")).toBeTruthy();
});

/** A mock server that has the setting off, so that only the button starts the timer. */
function byHand() {
  const mock = createMockApi();
  mock.data.settings.timer_on_typing = false;
  return mock;
}

test("Submit carries the timer's time, and the result compares it with the best", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  const { mock } = await open("/problems/longest-substring", byHand());
  await write(SOLUTION);
  const region = () => screen.getByRole("region", { name: "Console" });
  // Nothing started: no time is sent, and the result says so.
  await click(button("Submit"));
  await until(() =>
    expect(region().textContent).toContain("The timer was not running, so no time was saved."),
  );
  expect(mock.data.submissions[0]?.solve_time_seconds).toBeNull();

  // The first timed solve.
  await click(button("Start the timer"));
  await pass(90_000);
  await click(button("Submit"));
  await until(() => expect(region().textContent).toContain("solved in 01:30"));
  expect(region().textContent).toContain("Your first timed solve.");
  // The pill turns to the Easy colours, with a tick, and keeps the time it took.
  expect(document.querySelector(".mc-timer")?.className).toContain("mc-timer-accepted");
  expect(screen.getByRole("timer").textContent).toBe("01:30");
  expect(mock.data.submissions[0]?.solve_time_seconds).toBe(90);

  // A faster one is a new best, and says what the best was.
  await click(button("Start again"));
  await pass(62_000);
  await click(button("Submit"));
  await until(() => expect(region().textContent).toContain("solved in 01:02"));
  expect(region().textContent).toContain("A new best: it was 01:30.");
  expect(mock.data.submissions[0]?.solve_time_seconds).toBe(62);

  // A slower one keeps the best.
  await click(button("Start again"));
  await pass(80_000);
  await click(button("Submit"));
  await until(() => expect(region().textContent).toContain("solved in 01:20"));
  expect(region().textContent).toContain("Your best is 01:02.");
  expect(mock.data.submissions[0]?.solve_time_seconds).toBe(80);
});

test("a lesson pauses the timer and the way back resumes from there", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  const { router } = await open();
  await click(button("Start the timer"));
  await pass(754_250);
  expect(timer()).toBe("12:34");

  await act(async () => void router.navigate("/wiki/two-pointers"));
  await until(() => expect(screen.getByText("Timer paused at 12:34.")).toBeTruthy());
  expect(button(`Back to ${LONGEST}`)).toBeTruthy();

  await click(button(`Back to ${LONGEST}`));
  await until(() => expect(document.querySelector(".cm-editor")).not.toBeNull());
  expect(timer()).toBe("12:34");
  expect(button("Start the timer")).toBeTruthy();

  await click(button("Start the timer"));
  await pass(2_250);
  expect(timer()).toBe("12:36");

  // Leaving for another problem resets it.
  await act(async () => void router.navigate("/problems/two-sum"));
  await until(() => expect(timer()).toBe("00:00"));
});

test("a result seen again after the Wiki does not stop a timer started since", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  const { router } = await open("/problems/longest-substring", byHand());
  await write(SOLUTION);
  await click(button("Start the timer"));
  await pass(90_000);
  await click(button("Submit"));
  await until(() => expect(button("Start again")).toBeTruthy());

  await click(button("Start again"));
  await pass(5_250);
  await act(async () => void router.navigate("/wiki/two-pointers"));
  await until(() => expect(screen.getByText("Timer paused at 00:05.")).toBeTruthy());
  await click(button(`Back to ${LONGEST}`));
  await until(() => expect(document.querySelector(".cm-editor")).not.toBeNull());
  expect(screen.getByRole("region", { name: "Console" }).textContent).toContain("solved in 01:30");
  expect(timer()).toBe("00:05");
  expect(button("Start the timer")).toBeTruthy();
});

test("the minutes can be emptied and typed again", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  await open();
  await click(button("Timer options"));
  await click(button("Countdown"));
  const field = screen.getByRole<HTMLInputElement>("spinbutton", { name: "Countdown minutes" });
  const type = (value: string) =>
    act(async () => void fireEvent.change(field, { target: { value } }));
  await type("");
  expect(field.value).toBe("");
  await type("3");
  await type("30");
  expect(button("Start from 30:00")).toBeTruthy();

  // Left empty, or over the most, it shows what the timer has.
  await type("");
  await act(async () => void fireEvent.blur(field));
  expect(field.value).toBe("30");
  await type("900");
  await act(async () => void fireEvent.blur(field));
  expect(field.value).toBe("600");
});

const region = () => screen.getByRole("region", { name: "Console" });

test("the first change to the code starts the timer, and an Accepted Submit saves its time", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  const { mock } = await open();
  await pass(10_000);
  expect(timer()).toBe("00:00");
  expect(document.querySelector(".mc-timer")?.className).toContain("mc-timer-idle");

  await write(SOLUTION);
  // Running, in the accent colour, as when started by hand.
  expect(button("Pause the timer")).toBeTruthy();
  expect(document.querySelector(".mc-timer")?.className).toContain("mc-timer-running");
  await pass(90_250);
  expect(timer()).toBe("01:30");
  // Another change goes on counting; it does not start the timer again.
  await write(`${SOLUTION}\n`);
  await pass(1_000);
  expect(timer()).toBe("01:31");

  await click(button("Submit"));
  await until(() => expect(region().textContent).toContain("solved in 01:31"));
  expect(mock.data.submissions[0]?.solve_time_seconds).toBe(91);

  // After an Accepted Submit the time stays what it was, and typing does not start a new run.
  await write(`${SOLUTION}\n\n`);
  await pass(5_000);
  expect(timer()).toBe("01:31");
  expect(button("Start again")).toBeTruthy();
});

test("a paste starts it too, and so does an undo", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  await open();
  await write(SOLUTION, "input.paste");
  expect(button("Pause the timer")).toBeTruthy();
  await pass(1_000);
  await click(button("Reset the timer"));
  expect(button("Start the timer")).toBeTruthy();
  await write("", "undo");
  expect(button("Pause the timer")).toBeTruthy();
});

test("a timer paused by hand stays paused while typing", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  await open();
  await write("x = 1\n");
  await pass(3_250);
  await click(button("Pause the timer"));
  expect(timer()).toBe("00:03");

  await write("x = 2\n");
  await pass(5_000);
  expect(timer()).toBe("00:03");
  expect(button("Start the timer")).toBeTruthy();
  // The play button works as it did.
  await click(button("Start the timer"));
  await pass(2_250);
  expect(timer()).toBe("00:05");
});

test("with the setting off nothing starts by itself, and the play button still does", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  await open("/problems/longest-substring", byHand());
  await write(SOLUTION);
  await pass(10_000);
  expect(timer()).toBe("00:00");
  expect(button("Start the timer")).toBeTruthy();
  await click(button("Start the timer"));
  await pass(2_250);
  expect(timer()).toBe("00:02");
});

test("Reset and Format change the code but start no timer", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  await open();
  await write("x = 1   \n\n\n");
  await pass(1_000);
  await click(button("Reset the timer"));
  expect(timer()).toBe("00:00");

  await click(button("Format"));
  await until(() => expect(view().state.doc.toString()).toBe("x = 1\n"));
  expect(button("Start the timer")).toBeTruthy();
  expect(timer()).toBe("00:00");

  await click(button("Reset"));
  await click(button("Reset code"));
  await settle();
  expect(view().state.doc.toString()).not.toBe("x = 1\n");
  expect(button("Start the timer")).toBeTruthy();
  await pass(5_000);
  expect(timer()).toBe("00:00");
});

test("another problem does not carry a started timer over", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  const { router } = await open();
  await write(SOLUTION);
  await pass(4_250);
  expect(timer()).toBe("00:04");

  await act(async () => void router.navigate("/problems/two-sum"));
  await until(() => expect(timer()).toBe("00:00"));
  expect(button("Start the timer")).toBeTruthy();
  await pass(5_000);
  expect(timer()).toBe("00:00");
});
