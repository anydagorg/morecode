import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useLayoutEffect, useRef } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, test, vi } from "vitest";
import { RowLink } from "./RowLink";
import { StepTip } from "./StepTip";

/*
 * The step's tooltip in a row that is a link (C2). jsdom has no layout, so the step's box is given
 * here; where the tooltip is drawn, and that the row still opens under it, is
 * `desktop/e2e/layout.mjs`.
 */

const TIP = "Pass and it comes back in 3 days";

beforeEach(() => {
  render(
    <MemoryRouter>
      <ul>
        <li className="mc-link-row">
          <RowLink to="/there" does="review" describedBy="tip">
            Two Sum
          </RowLink>
          <StepTip step={0} id="tip">
            {TIP}
          </StepTip>
        </li>
      </ul>
      <button type="button">Elsewhere</button>
    </MemoryRouter>,
  );
  const place = document.querySelector(".mc-step-place") as HTMLElement;
  vi.spyOn(place, "getBoundingClientRect").mockReturnValue(new DOMRect(200, 10, 100, 20));
});

const tip = () => screen.queryByRole("tooltip");
const row = () => screen.getByRole("listitem");
const link = () => screen.getByRole("link");
/** The pointer over the row, whose link is over everything in it. */
const point = (clientX: number, clientY = 20) =>
  fireEvent(link(), new MouseEvent("pointermove", { bubbles: true, clientX, clientY }));
const pressEscape = () =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

test("the tooltip shows while the pointer is over the step, though the link is over it", () => {
  expect(tip()).toBeNull();
  point(50);
  expect(tip()).toBeNull();
  point(250);
  expect(tip()?.textContent).toBe(TIP);
  point(320);
  expect(tip()).toBeNull();
  point(250);
  fireEvent.pointerLeave(row());
  expect(tip()).toBeNull();
});

test("it shows while the row's link has the keyboard's focus, with no tab stop of its own", () => {
  act(() => link().focus());
  expect(tip()?.textContent).toBe(TIP);
  // The pointer over the rest of the row, and away, leaves it.
  point(50);
  fireEvent.pointerLeave(row());
  expect(tip()).toBeTruthy();
  act(() => screen.getByRole("button").focus());
  expect(tip()).toBeNull();
  expect(row().querySelectorAll("a, button, [tabindex]")).toHaveLength(1);
});

/** A row whose link has the focus before anything after the drawing runs. */
function FocusedAtOnce() {
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => list.current?.querySelector("a")?.focus(), []);
  return (
    <ul ref={list}>
      <li className="mc-link-row">
        <RowLink to="/there" does="review" describedBy="tip">
          Two Sum
        </RowLink>
        <StepTip step={0} id="tip">
          {TIP}
        </StepTip>
      </li>
    </ul>
  );
}

test("it shows for a focus that comes as the row is drawn", () => {
  cleanup();
  render(<FocusedAtOnce />, { wrapper: MemoryRouter });
  expect(document.activeElement).toBe(link());
  expect(tip()?.textContent).toBe(TIP);
});

test("Escape hides it until the pointer or the focus comes again", () => {
  point(250);
  pressEscape();
  expect(tip()).toBeNull();
  point(260);
  expect(tip()).toBeNull();
  point(50);
  point(250);
  expect(tip()).toBeTruthy();
  fireEvent.pointerLeave(row());

  act(() => link().focus());
  pressEscape();
  expect(tip()).toBeNull();
  act(() => link().blur());
  act(() => link().focus());
  expect(tip()).toBeTruthy();
});

test("the link is described by it, shown or not", () => {
  expect(link().getAttribute("aria-describedby")).toBe("tip");
  expect(document.getElementById("tip")?.textContent).toBe(TIP);
  expect(link().getAttribute("aria-label")).toBe("Two Sum, review");
});
