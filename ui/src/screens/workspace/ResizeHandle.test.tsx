import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import fc from "fast-check";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../../App";
import { createApi } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { routes } from "../../routes";
import { ResizeHandle } from "./ResizeHandle";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.head.querySelector("#sizes")?.remove();
});

const KEY = "test.size";
// By its label: the role gives a hidden element no name.
const separator = (name = "Resize it") => screen.getByLabelText(name);
const value = (of = separator()) => Number(of.getAttribute("aria-valuenow"));
const press = (key: string, init: KeyboardEventInit = {}, on = separator()) =>
  act(async () => void fireEvent.keyDown(on, { key, ...init }));

/**
 * jsdom lays nothing out: this is the flex box of the stylesheet, `whole` px long, whose two panes
 * have a smallest size. The sized one is `percent` of it, within what the two allow.
 */
function layOut(pane: "left" | "below", box: { whole: number; sized: number; other: number }) {
  const left = pane === "left";
  const style = document.createElement("style");
  style.id = "sizes";
  const side = left ? "min-width" : "min-height";
  style.textContent = `.sized { ${side}: ${box.sized}px } .other { ${side}: ${box.other}px }`;
  document.head.append(style);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const parent = this.closest<HTMLElement>(".box");
    const percent = Number(parent?.style.getPropertyValue("--size"));
    const free = box.whole - 9;
    const sized = Math.max(
      box.sized,
      Math.min((percent / 100) * box.whole, free - Math.max(0, box.other)),
    );
    const length = this === parent ? box.whole : this.matches(".sized") ? sized : free - sized;
    return new DOMRect(0, 0, left ? length : 10, left ? 10 : length);
  });
}

function show(pane: "left" | "below") {
  const sized = <div className="sized" />;
  const other = <div className="other" />;
  return render(
    <div className="box">
      {pane === "left" ? sized : other}
      <ResizeHandle pane={pane} label="Resize it" variable="--size" initial={50} storageKey={KEY} />
      {pane === "left" ? other : sized}
    </div>,
  );
}

/** A pointer that moves the handle, as the browser captures it. */
function pointer(on = separator()) {
  on.setPointerCapture = () => {};
  const send = (type: "pointerDown" | "pointerMove" | "lostPointerCapture", at = 0, button = 0) =>
    act(async () => fireEvent[type](on, { pointerId: 1, clientX: at, clientY: at, button }));
  return {
    down: (at: number, button = 0) => send("pointerDown", at, button),
    move: (at: number) => send("pointerMove", at),
    up: () => send("lostPointerCapture"),
  };
}

test.each([
  ["left", "vertical", "ArrowRight", "ArrowLeft"],
  ["below", "horizontal", "ArrowUp", "ArrowDown"],
] as const)("moves the pane %s it with the keys", async (pane, orientation, more, less) => {
  layOut(pane, { whole: 1000, sized: 200, other: 300 });
  show(pane);
  expect(separator().getAttribute("aria-orientation")).toBe(orientation);
  expect(separator().tabIndex).toBe(0);
  expect(value()).toBe(50);
  expect(separator().getAttribute("aria-valuemin")).toBe("20");
  // 1000 px, less the handle's 9 and the other pane's 300.
  expect(separator().getAttribute("aria-valuemax")).toBe("69");

  await press(more);
  expect(value()).toBe(52);
  await press(less, { shiftKey: true });
  expect(value()).toBe(42);
  await press("End");
  expect(value()).toBe(69);
  await press(more);
  expect(value()).toBe(69);
  await press("Home");
  expect(value()).toBe(20);

  // Another key, or one of the app's shortcuts, is not the handle's.
  await press("Enter");
  await press(more, { altKey: true });
  await press(more, { ctrlKey: true });
  expect(value()).toBe(20);
});

test.each([
  ["left", 1],
  ["below", -1],
] as const)("drags the pane %s it, up to the limits", async (pane, sign) => {
  layOut(pane, { whole: 1000, sized: 200, other: 300 });
  show(pane);
  const { down, move, up } = pointer();

  await move(700);
  expect(value()).toBe(50);
  // The pane moves by what the pointer does, wherever on the handle it was pressed.
  await down(504);
  await move(504 + 100 * sign);
  expect(value()).toBe(60);
  await move(504 + 5000 * sign);
  expect(value()).toBe(69);
  await move(504 - 5000 * sign);
  expect(value()).toBe(20);
  await move(504 - 100 * sign);
  expect(value()).toBe(40);
  await up();
  await move(504);
  expect(value()).toBe(40);

  // Only the main button drags.
  await down(504, 2);
  await move(504 + 100 * sign);
  expect(value()).toBe(40);

  await act(async () => fireEvent.doubleClick(separator()));
  expect(value()).toBe(50);
});

test("dragging selects no text and leaves the focus alone", async () => {
  show("left");
  separator().setPointerCapture = () => {};
  const pressed = fireEvent.pointerDown(separator(), { pointerId: 1, button: 0 });
  expect(pressed).toBe(false); // prevented: no mousedown follows, so no selection and no focus
});

test("keeps the size between visits, and ignores what is not one", async () => {
  show("left");
  await press("ArrowRight");
  expect(localStorage.getItem(KEY)).toBe("52");
  cleanup();
  show("left");
  expect(value()).toBe(52);

  for (const broken of ["", "wide", "-3", "0", "100", "NaN", "Infinity"]) {
    cleanup();
    localStorage.setItem(KEY, broken);
    show("left");
    expect(value()).toBe(50);
  }
});

test("works with storage blocked", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    clear: () => {},
  });
  show("left");
  await press("ArrowRight");
  expect(value()).toBe(52);
});

test("a window too small for the size limits what is shown, not what is kept", async () => {
  localStorage.setItem(KEY, "80");
  layOut("left", { whole: 1000, sized: 200, other: 300 });
  show("left");
  expect(value()).toBe(69);
  expect(localStorage.getItem(KEY)).toBe("80");
  expect(document.querySelector<HTMLElement>(".box")?.style.getPropertyValue("--size")).toBe("80");

  // A key starts from what is shown.
  await press("ArrowLeft");
  expect(value()).toBe(67);
});

test("no series of moves takes either pane under its smallest size", async () => {
  const moves = fc.array(
    fc.oneof(
      fc.constantFrom("ArrowRight", "ArrowLeft", "Home", "End"),
      fc.integer({ min: -3000, max: 3000 }),
    ),
    { maxLength: 12 },
  );
  const box = fc.record({
    // A pane with no size at all is one that is not laid out.
    sized: fc.integer({ min: 1, max: 400 }),
    other: fc.integer({ min: 0, max: 400 }),
    spare: fc.integer({ min: 0, max: 1500 }),
  });
  await fc.assert(
    fc.asyncProperty(box, moves, async ({ sized, other, spare }, series) => {
      const whole = sized + other + 9 + spare + 1;
      layOut("left", { whole, sized, other });
      show("left");
      try {
        const { down, move, up } = pointer();
        for (const one of series) {
          if (typeof one === "string") await press(one);
          else {
            await down(0);
            await move(one);
            await up();
          }
          const kept = (Number(localStorage.getItem(KEY) ?? 50) / 100) * whole;
          // A hundredth of a percent is what the rounding may take.
          const slack = whole / 10_000;
          expect(kept).toBeGreaterThanOrEqual(sized - slack);
          expect(kept).toBeLessThanOrEqual(whole - 9 - other + slack);
        }
      } finally {
        cleanup();
        vi.restoreAllMocks();
        document.head.querySelector("#sizes")?.remove();
        localStorage.clear();
      }
    }),
    { numRuns: 60 },
  );
});

test("in one column, only the pane's own limits hold", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("innerHeight", 1000);
  layOut("below", { whole: 3000, sized: 120, other: 2000 });
  const style = document.head.querySelector("#sizes");
  if (style) style.textContent += ".sized { max-height: 420px }";
  show("below");
  // Of the window, not of a column as long as the problem.
  expect(separator().getAttribute("aria-valuemax")).toBe("42");
  expect(separator().getAttribute("aria-valuemin")).toBe("12");
});

test("a problem has one on each boundary, and each keeps its own size", async () => {
  const open = async () => {
    const router = createMemoryRouter(routes, { initialEntries: ["/problems/longest-substring"] });
    const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
    render(<App api={api} router={router} />);
    await screen.findByRole("tablist", { name: "Problem" });
    await waitFor(() => expect(document.querySelector(".cm-editor")).not.toBeNull());
  };
  const names = ["Resize the problem", "Resize the reading panel", "Resize the console"] as const;
  await open();
  expect(names.map((name) => value(separator(name)))).toEqual([44, 58, 50]);
  // The wiki and the console are closed, so there is nothing to resize.
  expect(names.map((name) => separator(name).hidden)).toEqual([false, true, true]);

  await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Test cases" })));
  await act(async () => fireEvent.keyDown(document.body, { key: "w", altKey: true }));
  expect(names.map((name) => separator(name).hidden)).toEqual([false, false, false]);

  await press("ArrowRight", {}, separator(names[0]));
  await press("ArrowDown", {}, separator(names[1]));
  await press("ArrowUp", { shiftKey: true }, separator(names[2]));
  expect(names.map((name) => value(separator(name)))).toEqual([46, 56, 60]);

  // Folding the console away and opening it again keeps its size.
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Close the console" })));
  expect(separator(names[2]).hidden).toBe(true);
  await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Test cases" })));
  expect(value(separator(names[2]))).toBe(60);

  cleanup();
  await open();
  expect(names.map((name) => value(separator(name)))).toEqual([46, 56, 60]);
});
