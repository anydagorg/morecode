import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { describe, expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";
import { formatMb, perRun } from "./Settings";

function open(mock = createMockApi()) {
  // The machine is answered late, as on a busy machine, so every test waits for the screen's data.
  mock.on("GET /api/machine", async () => {
    await new Promise((done) => setTimeout(done, 30));
    return json(mock.data.machine);
  });
  const router = createMemoryRouter(routes, { initialEntries: ["/settings"] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  return mock;
}

/**
 * Waits for the loaded screen. The title is on the loading screen too, so it proves nothing: the
 * heading of a section that only exists once both reads have answered does.
 */
const loaded = () => screen.findByRole("heading", { level: 2, name: "This machine" });

const slider = (name: string) => screen.getByRole<HTMLInputElement>("slider", { name });
const save = () => screen.getByRole<HTMLButtonElement>("button", { name: "Save limits" });
const theme = () => document.documentElement.dataset.theme;

test("the sliders stop at the machine's limits", async () => {
  open();
  await loaded();
  expect(slider("Workers").max).toBe("8");
  expect(slider("Workers").min).toBe("1");
  expect(slider("Memory budget").min).toBe("256");
  expect(slider("Memory budget").max).toBe("12288");
  expect(screen.getByText("Up to 4 runs at once, 512 MB each.")).toBeTruthy();
});

test("the sentence follows the sliders, and save stays off until something changed", async () => {
  open();
  await loaded();
  expect(save().disabled).toBe(true);
  fireEvent.change(slider("Workers"), { target: { value: "2" } });
  expect(screen.getByText("Up to 2 runs at once, 1.0 GB each.")).toBeTruthy();
  expect(save().disabled).toBe(false);
});

test("saves only the limits that changed, and shows the server's answer", async () => {
  const mock = open();
  await loaded();
  fireEvent.change(slider("Workers"), { target: { value: "6" } });
  fireEvent.click(save());
  await waitFor(() => expect(mock.data.settings.workers).toBe(6));
  expect(mock.data.settings.memory_budget_mb).toBe(2048);
  await waitFor(() => expect(save().disabled).toBe(true));
});

test("a refusal from the API is shown inline, and nothing is saved", async () => {
  const mock = open();
  mock.on("PATCH /api/settings", () =>
    refuse(422, "invalid_workers", "Workers must be from 1 to the 8 cores here."),
  );
  await loaded();
  fireEvent.change(slider("Workers"), { target: { value: "8" } });
  fireEvent.click(save());
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("Workers must be from 1 to the 8 cores");
  expect(mock.data.settings.workers).toBe(4);
});

test("picking a theme applies it and saves it", async () => {
  const mock = open();
  await loaded();
  fireEvent.click(screen.getByRole("radio", { name: /^Paper dark/ }));
  await waitFor(() => expect(mock.data.settings.theme).toBe("paper-dark"));
  expect(theme()).toBe("paper-dark");
});

test("the text sizes apply at once, are saved, and go back to the defaults", async () => {
  const mock = open();
  await loaded();
  const size = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
  const back = size("Back to the default sizes");
  expect(back.disabled).toBe(true);
  expect(size("100%").getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(size("125%"));
  expect(size("125%").getAttribute("aria-pressed")).toBe("true");
  expect(document.documentElement.style.getPropertyValue("--mc-text-scale")).toBe("1.25");
  fireEvent.change(slider("Code"), { target: { value: "20" } });
  await waitFor(() => expect(mock.data.settings.code_size_px).toBe(20));
  expect(mock.data.settings.app_text_percent).toBe(125);

  fireEvent.click(back);
  expect(slider("Code").value).toBe("13");
  await waitFor(() => expect(mock.data.settings.app_text_percent).toBe(100));
  expect(mock.data.settings.code_size_px).toBe(13);
});

test("a text size the server does not take says so", async () => {
  const mock = open();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_code_size_px", "Not that size."));
  await loaded();
  fireEvent.click(screen.getByRole("button", { name: /^Larger code/ }));
  expect((await screen.findByRole("alert")).textContent).toContain("Not that size.");
  expect(slider("Code").value).toBe("14");
});

test("a theme the server refuses goes back to the one before", async () => {
  const mock = open();
  mock.on("PATCH /api/settings", () => refuse(422, "invalid_theme", "No such theme."));
  await loaded();
  const before = theme();
  fireEvent.click(screen.getByRole("radio", { name: /^Paper dark/ }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  await waitFor(() => expect(theme()).toBe(before));
  expect(mock.data.settings.theme).toBe("system");
});

test("the machine's sandbox and load are shown", async () => {
  open();
  await loaded();
  expect(screen.getByText("Full: every layer is on.")).toBeTruthy();
  expect(screen.getByText("bubblewrap")).toBeTruthy();
  expect(screen.getByText("0 running, 0 waiting, 0 MB reserved")).toBeTruthy();
});

const recalibrate = () => screen.getByRole<HTMLButtonElement>("button", { name: "Recalibrate" });
const STALE = /measured with another runtime/;
const BUSY = /CPUs busy while it measured/;
const when = (ms: number) => new Date(ms).toLocaleString();

/** The calibration route held open, so the test sends each event when it likes. */
function heldCalibration(mock: ReturnType<typeof createMockApi>) {
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined;
  const state = { cancelled: false };
  mock.on("POST /api/machine/calibration", () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        stream = controller;
      },
      cancel() {
        state.cancelled = true;
      },
    });
    return new Response(body, { headers: { "content-type": "text/event-stream" } });
  });
  return {
    state,
    send(event: Schemas["CalibrationEvent"]) {
      const text = `event: ${event.event}\ndata: ${JSON.stringify(event)}\n\n`;
      stream?.enqueue(new TextEncoder().encode(text));
    },
    close: () => stream?.close(),
  };
}

test("shows the machine's speed and when it was calibrated", async () => {
  const mock = open();
  await loaded();
  expect(screen.getByText(/1\.25×/)).toBeTruthy();
  const at = mock.data.machine.calibration?.calibrated_at ?? 0;
  expect(screen.getByText(when(at))).toBeTruthy();
  expect(screen.queryByText(STALE)).toBeNull();
});

test("says when the machine was never calibrated", async () => {
  const mock = createMockApi();
  mock.data.machine.calibration = null;
  open(mock);
  await loaded();
  expect(screen.getByText("Never calibrated.")).toBeTruthy();
  expect(recalibrate().disabled).toBe(false);
});

test("says when the calibration is from another runtime", async () => {
  const mock = createMockApi();
  mock.data.machine.calibration = {
    speed_factor: 1,
    calibrated_at: 0,
    current: false,
    other_work: null,
  };
  open(mock);
  await loaded();
  expect(screen.getByText(STALE)).toBeTruthy();
  expect(screen.queryByText(BUSY)).toBeNull();
});

test("says when the calibration was made while the machine was busy", async () => {
  const mock = createMockApi();
  mock.data.machine.calibration = {
    speed_factor: 0.7,
    calibrated_at: 0,
    current: true,
    other_work: { busy_cpus: 11.46, cpus: 12, busy: true },
  };
  open(mock);
  await loaded();
  expect(screen.getByText(BUSY).textContent).toBe(
    "Other work kept 11.5 of 12 CPUs busy while it measured, so it is likely slower than this machine. " +
      "It is measured again at the next start; or Recalibrate when the machine is idle.",
  );
  expect(screen.queryByText(STALE)).toBeNull();
});

test("a calibration on a busy machine that was not kept says why", async () => {
  const mock = createMockApi();
  const calibration = heldCalibration(mock);
  open(mock);
  await loaded();
  fireEvent.click(recalibrate());
  await waitFor(() => expect(mock.requests).toContain("POST /api/machine/calibration"));
  calibration.send({
    event: "finished",
    outcome: "busy",
    speed_factor: 0.7,
    timed: 0,
    failed: [],
    other_work: { busy_cpus: 11.46, cpus: 12, busy: true },
    error:
      "other work kept 11.5 of 12 CPUs busy while it measured, so this calibration (speed " +
      "factor 0.70) was not kept: the one made earlier on an idle machine (speed factor 1.25) stays",
  });
  calibration.close();
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The machine was not calibrated: other work kept 11.5 of 12 CPUs busy while it measured, so " +
      "this calibration (speed factor 0.70) was not kept: the one made earlier on an idle machine " +
      "(speed factor 1.25) stays",
  );
  // Said once, and the earlier one is still the machine's speed.
  expect(screen.getAllByText(BUSY)).toHaveLength(1);
  expect(screen.getByText(/1\.25×/)).toBeTruthy();
});

test("a busy calibration that was kept is warned of once", async () => {
  const mock = createMockApi();
  const calibration = heldCalibration(mock);
  open(mock);
  await loaded();
  fireEvent.click(recalibrate());
  await waitFor(() => expect(mock.requests).toContain("POST /api/machine/calibration"));
  const other_work = { busy_cpus: 1.2, cpus: 1.5, busy: true };
  // As the server stores it, with nothing better to keep.
  mock.data.machine.calibration = {
    speed_factor: 0.7,
    calibrated_at: 0,
    current: true,
    other_work,
  };
  calibration.send({
    event: "finished",
    outcome: "calibrated",
    speed_factor: 0.7,
    timed: 3,
    failed: [],
    other_work,
    error: null,
  });
  calibration.close();
  expect(await screen.findByText("Calibrated: 3 problems timed.")).toBeTruthy();
  expect(await screen.findByText(/0\.70×/)).toBeTruthy();
  expect(screen.getAllByText(BUSY).map((warning) => warning.textContent)).toEqual([
    "Other work kept 1.2 of 1.5 CPUs busy while it measured, so it is likely slower than this " +
      "machine. It is measured again at the next start; or Recalibrate when the machine is idle.",
  ]);
});

test("Recalibrate calls the calibration route and shows the new speed", async () => {
  const mock = createMockApi();
  mock.data.machine.calibration = null;
  open(mock);
  await loaded();
  fireEvent.click(recalibrate());
  expect(
    await screen.findByText("Calibrated. Each problem is timed on its next run."),
  ).toBeTruthy();
  expect(mock.requests).toContain("POST /api/machine/calibration");
  expect(screen.getByText(/1\.50×/)).toBeTruthy();
  expect(screen.queryByText("Never calibrated.")).toBeNull();
  expect(recalibrate().disabled).toBe(false);
});

test("a calibration's progress is shown while it runs, then what could not be timed", async () => {
  const mock = createMockApi();
  const calibration = heldCalibration(mock);
  open(mock);
  await loaded();
  fireEvent.click(recalibrate());
  expect(recalibrate().disabled).toBe(true);
  await waitFor(() => expect(mock.requests).toContain("POST /api/machine/calibration"));
  calibration.send({ event: "queued" });
  expect(await screen.findByText("Waiting for the runs before it to end…")).toBeTruthy();
  calibration.send({ event: "progress", done: 0, total: 3, slug: null });
  expect(await screen.findByText("Measuring the machine (1 of 3)…")).toBeTruthy();
  calibration.send({ event: "progress", done: 2, total: 3, slug: "two-sum" });
  expect(await screen.findByText("Timing two-sum (3 of 3)…")).toBeTruthy();
  const bar = screen.getByRole<HTMLProgressElement>("progressbar", { name: "Calibration" });
  expect([bar.value, bar.max]).toEqual([2, 3]);
  calibration.send({
    event: "finished",
    outcome: "calibrated",
    speed_factor: 2,
    timed: 1,
    failed: [{ slug: "3sum", reason: "the reference crashed" }],
    other_work: { busy_cpus: 9, cpus: 12, busy: true },
    error: null,
  });
  calibration.close();
  expect(await screen.findByText("Calibrated: 1 problem timed.")).toBeTruthy();
  expect(screen.getByText("3sum").parentElement?.textContent).toBe("3sum: the reference crashed");
  expect(recalibrate().disabled).toBe(false);
});

test("a calibration of the machine alone counts no steps", async () => {
  const mock = createMockApi();
  const calibration = heldCalibration(mock);
  open(mock);
  await loaded();
  fireEvent.click(recalibrate());
  await waitFor(() => expect(mock.requests).toContain("POST /api/machine/calibration"));
  calibration.send({ event: "progress", done: 0, total: 1, slug: null });
  expect(await screen.findByText("Measuring the machine…")).toBeTruthy();
  expect(screen.queryByRole("progressbar", { name: "Calibration" })).toBeNull();
  calibration.close();
});

test.each(["cancelled", "failed"] as const)("a %s calibration says why", async (outcome) => {
  const mock = createMockApi();
  const calibration = heldCalibration(mock);
  open(mock);
  await loaded();
  fireEvent.click(recalibrate());
  await waitFor(() => expect(mock.requests).toContain("POST /api/machine/calibration"));
  calibration.send({
    event: "finished",
    outcome,
    speed_factor: null,
    timed: 0,
    failed: [],
    other_work: null,
    error: "the benchmark did not run",
  });
  calibration.close();
  expect((await screen.findByRole("alert")).textContent).toContain("the benchmark did not run");
  expect(screen.getByText(/1\.25×/)).toBeTruthy();
});

test("a stream that ends too early, and a refusal, are shown", async () => {
  const mock = createMockApi();
  const calibration = heldCalibration(mock);
  open(mock);
  await loaded();
  fireEvent.click(recalibrate());
  await waitFor(() => expect(mock.requests).toContain("POST /api/machine/calibration"));
  calibration.close();
  expect((await screen.findByRole("alert")).textContent).toContain("ended before the calibration");

  mock.on("POST /api/machine/calibration", () =>
    refuse(503, "shutting_down", "MoreCode is shutting down."),
  );
  fireEvent.click(recalibrate());
  expect(await screen.findByText(/MoreCode is shutting down/)).toBeTruthy();
});

test("says so when the new speed cannot be read after a calibration", async () => {
  const mock = open();
  await loaded();
  mock.on("GET /api/machine", () => refuse(500, "internal_error", "The store is busy."));
  fireEvent.click(recalibrate());
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The machine was calibrated, but its new speed was not read: The store is busy.",
  );
});

test("leaving the screen stops reading the calibration", async () => {
  const mock = createMockApi();
  const calibration = heldCalibration(mock);
  open(mock);
  await loaded();
  fireEvent.click(recalibrate());
  await waitFor(() => expect(mock.requests).toContain("POST /api/machine/calibration"));
  calibration.send({ event: "queued" });
  await screen.findByText("Waiting for the runs before it to end…");
  cleanup();
  await waitFor(() => expect(calibration.state.cancelled).toBe(true));
});

test("formats memory, and a budget of no workers shares out nothing", () => {
  expect(formatMb(512)).toBe("512 MB");
  expect(formatMb(2048)).toBe("2.0 GB");
  expect(perRun(2048, 0)).toBe(0);
});

describe("the limits sentence", () => {
  test("no run takes more than the budget shares out", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1 << 20 }),
        fc.integer({ min: 1, max: 64 }),
        (budget, workers) => {
          expect(perRun(budget, workers) * workers).toBeLessThanOrEqual(budget);
        },
      ),
    );
  });
});
