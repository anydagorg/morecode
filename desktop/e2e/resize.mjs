/*
 * The panes of a problem can be resized, and no size loses a control (docs/architecture/ui.md, "The
 * panes"). jsdom has no layout, so this is checked here: every handle is dragged past both its ends,
 * in a large and in a small window, at two text sizes, and the window is made smaller and larger.
 *
 * It runs in Chrome, or the browser that `MORECODE_E2E_BROWSER` names, on a `morecode serve` of its
 * own. `MORECODE_BIN` is the binary, as in layout.mjs. `scripts/e2e.sh` runs it on every change.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve, step } from "./support.mjs";

const executablePath = process.env.MORECODE_E2E_BROWSER || undefined;

const LARGE = [1440, 900];
const SMALL = [900, 600];
/** The smallest window of the desktop app, and the narrowest with the panes side by side. */
const SMALLEST = [800, 560];
const NARROWEST = [760, 900];

/** What each handle is called, and which way its pane grows. */
const HANDLES = [
  ["Resize the problem", 1, 0],
  ["Resize the reading panel", 0, -1],
  ["Resize the console", 0, -1],
];
const FAR = 5000;

/** What is wrong with the panes as they are now: a control out of sight, or a pane too small. */
function faults() {
  const found = [];
  const box = (selector) => document.querySelector(selector).getBoundingClientRect();
  const panes = {
    "the problem's tabs": [".mc-ws-tabs", ".mc-ws-left"],
    "the wiki's bar": [".mc-ws-wiki-bar", ".mc-ws-wiki"],
    "the bar": [".mc-app-bar", "body"],
    "the status line": [".mc-ws-status", ".mc-ws-code"],
    "the console's bar": [".mc-console-head", ".mc-ws-console"],
  };
  for (const [name, [bar, pane]] of Object.entries(panes)) {
    const around = box(pane);
    const rows = new Set();
    for (const control of document.querySelectorAll(`${bar} button`)) {
      const { left, right, top, bottom } = control.getBoundingClientRect();
      const what = `${name}: ${control.getAttribute("aria-label") ?? control.textContent}`;
      if (
        left < around.left - 1 ||
        right > around.right + 1 ||
        top < around.top - 1 ||
        bottom > Math.min(around.bottom, innerHeight) + 1
      ) {
        found.push(`${what} is outside its pane`);
        continue;
      }
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      if (!control.contains(hit)) found.push(`${what} is covered by ${hit?.className}`);
      rows.add(Math.round((top + bottom) / 20));
    }
    if (rows.size === 0) found.push(`${name}: nothing is in sight`);
  }
  const editor = box(".mc-ws-editor").height;
  if (editor < 99) found.push(`the editor is ${editor} px high`);
  for (const pane of [
    ".mc-ws-panel:not([hidden])",
    ".mc-ws-wiki-body",
    ".mc-console-body:not([hidden])",
  ]) {
    const { height } = box(pane);
    if (height < 30) found.push(`${pane} is ${height} px high`);
  }
  for (const bar of [".mc-ws-tabs", ".mc-app-bar"]) {
    const children = [...document.querySelector(bar).children].filter(
      (child) => child.offsetHeight > 0 && !child.matches(".mc-ws-gap"),
    );
    const middles = new Set(
      children.map((child) => Math.round(child.offsetTop + child.offsetHeight / 2)),
    );
    // Two controls of one row can be a pixel apart.
    const rows = [...middles]
      .sort((a, b) => a - b)
      .filter((at, i, all) => i === 0 || at - all[i - 1] > 6);
    // Under 805 px with large text there is no room for both: the code keeps its width.
    if (rows.length > 2 && innerWidth >= 805) found.push(`${bar} is in ${rows.length} rows`);
  }
  const main = document.querySelector(".mc-main");
  if (main.scrollHeight > main.clientHeight + 1) found.push("the screen scrolls");
  if (main.scrollWidth > main.clientWidth + 1) found.push("the screen scrolls sideways");
  return found;
}

/** The code as the editor drew it: no line missing, and each number beside its line. */
function drawn() {
  const scroller = document.querySelector(".cm-scroller").getBoundingClientRect();
  const lines = [...document.querySelectorAll(".cm-line")].map((l) => l.getBoundingClientRect());
  const numbers = [...document.querySelectorAll(".cm-lineNumbers .cm-gutterElement")]
    .map((n) => n.getBoundingClientRect())
    .filter((n) => n.height > 0);
  return {
    missing: Math.max(0, scroller.bottom - lines.at(-1).bottom),
    apart: Math.max(
      ...lines.map((line) => Math.min(...numbers.map((number) => Math.abs(number.top - line.top)))),
    ),
  };
}

const sizes = (page) =>
  page.evaluate(() =>
    [".mc-ws-column", ".mc-ws-wiki", ".mc-ws-console"].map((pane) => {
      const { width, height } = document.querySelector(pane).getBoundingClientRect();
      return pane === ".mc-ws-column" ? width : height;
    }),
  );
const near = (is, should, what) =>
  is.forEach((size, i) => {
    assert(Math.abs(size - should[i]) <= 1, `${what}: ${is} px, not ${should} px`);
  });

const handle = (page, name) => page.getByRole("separator", { name });

/** Presses the handle, moves it by `dx`, `dy`, runs `during`, and lets go. */
async function drag(page, name, dx, dy, during = async () => {}) {
  const { x, y, width, height } = await handle(page, name).boundingBox();
  const [left, top] = [x + width / 2, y + height / 2];
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(left + dx / 2, top + dy / 2, { steps: 3 });
  await page.mouse.move(left + dx, top + dy, { steps: 3 });
  await during();
  await page.mouse.up();
}

async function resize(page, [width, height]) {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
}

/** A problem with the wiki and the console open, and `text` percent of the text's size. */
async function open(page, origin, text) {
  await page.goto(`${origin}/#/problems/3sum`);
  await page.evaluate(async (app_text_percent) => {
    const saved = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ app_text_percent }),
    });
    if (!saved.ok) throw new Error(await saved.text());
  }, text);
  await page.reload();
  await page.waitForFunction(
    (scale) => document.documentElement.style.getPropertyValue("--mc-text-scale") === scale,
    String(text / 100),
  );
  await page.locator(".mc-ws-title").waitFor();
  await page.getByRole("tab", { name: "Test cases", exact: true }).click();
  await page.keyboard.press("Alt+w");
  await page.locator(".mc-ws-wiki-body h1").waitFor();
}

const { address, stop } = await serve();
let browser = null;
try {
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: "chrome" }),
  });
  const page = await browser.newPage();
  const { origin } = new URL(address);
  await page.goto(address);
  await page.getByRole("heading", { name: "Today" }).waitFor();
  await page.goto(`${origin}/#/problems`);
  await page.locator(".mc-row").first().waitFor();

  await step("No pane can be dragged to a size that loses a control", async () => {
    const wrong = [];
    const check = async (when) => {
      for (const fault of await page.evaluate(faults)) wrong.push(`${when}: ${fault}`);
    };
    for (const text of [90, 100, 150]) {
      await resize(page, LARGE);
      await open(page, origin, text);
      for (const window of [LARGE, SMALL]) {
        for (const ends of [
          [1, 1, 1],
          [-1, -1, -1],
          [1, -1, 1],
          [-1, 1, -1],
        ]) {
          await resize(page, window);
          for (const [i, [name, dx, dy]] of HANDLES.entries()) {
            await drag(page, name, dx * ends[i] * FAR, dy * ends[i] * FAR);
            await check(`text at ${text}%, ${window}, ${name} to ${ends[i]}`);
          }
          const left = await sizes(page);
          for (const other of [SMALLEST, SMALL, LARGE, window]) {
            await resize(page, other);
            await check(`text at ${text}%, dragged at ${window} to ${ends}, then ${other}`);
          }
          near(await sizes(page), left, "back in the same window, the panes are");
        }
      }
    }
    assert.equal(wrong.length, 0, `${wrong.length} faults:\n${wrong.join("\n")}`);
  });

  await step("The code keeps its width in the narrowest window", async () => {
    await resize(page, NARROWEST);
    const [wide, code] = await page.evaluate(() => {
      const main = document.querySelector(".mc-main");
      return [
        main.scrollWidth - main.clientWidth,
        document.querySelector(".mc-ws-right").offsetWidth,
      ];
    });
    assert.equal(wide, 0);
    assert.equal(code, 490);
  });

  await step("The three handles look and work alike", async () => {
    await resize(page, LARGE);
    await open(page, origin, 100);
    const look = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".mc-ws-handle")].map((element) => {
          const { width, height } = element.getBoundingClientRect();
          const grip = element.firstElementChild.getBoundingClientRect();
          const [box, mark] = [element, element.firstElementChild].map((e) => getComputedStyle(e));
          return [
            Math.min(width, height),
            Math.min(grip.width, grip.height),
            Math.max(grip.width, grip.height),
            box.backgroundColor,
            mark.backgroundColor,
          ].join();
        }),
      );
    await page.mouse.move(0, 0);
    const [still, ...others] = await look();
    assert.deepEqual(others, [still, still]);

    const held = [];
    for (const [i, [name, dx, dy]] of HANDLES.entries()) {
      await handle(page, name).dblclick();
      const before = await sizes(page);
      // It follows the pointer, and shows that it is held, with the pointer off it.
      await drag(page, name, dx * 60, dy * 60, async () => {
        near([(await sizes(page))[i]], [before[i] + 60], name);
        held.push(
          (await look())[
            await handle(page, name).evaluate((one) =>
              [...document.querySelectorAll(".mc-ws-handle")].indexOf(one),
            )
          ],
        );
      });
      await handle(page, name).focus();
      await page.keyboard.press(dx ? "ArrowLeft" : "ArrowDown");
      assert((await sizes(page))[i] < before[i] + 59, `${name}: the arrow did nothing`);
      await handle(page, name).dblclick();
      near(await sizes(page), before, `${name}, after a double click`);
    }
    assert.notEqual(held[0], still);
    assert.deepEqual(held, [held[0], held[0], held[0]]);
  });

  await step("The bar fits one row at the default size, with the timer running", async () => {
    await resize(page, [1280, 800]);
    const bar = page.locator(".mc-app-bar");
    const { height } = await bar.boundingBox();
    await page.getByRole("button", { name: "Start the timer" }).click();
    // The header is at its widest with this button, which comes after the first second.
    await page.getByRole("button", { name: "Reset the timer" }).waitFor();
    assert.equal((await bar.boundingBox()).height, height);
    assert(height < 60, `the bar is ${height} px high`);
    await resize(page, LARGE);
  });

  // The mark, Reset and Settings are icons for this name to have their room (C10).
  await step("A long name is whole at 1280 px, and is what gives way at 800 px", async () => {
    const other = await page.context().newPage();
    await resize(other, [1280, 800]);
    await other.goto(`${origin}/#/problems/longest-substring`);
    await other.getByRole("button", { name: "Start the timer" }).click();
    await other.getByRole("button", { name: "Reset the timer" }).waitFor();
    const look = () =>
      other.locator(".mc-app-bar").evaluate((bar) => {
        const { scrollWidth, clientWidth } = bar.querySelector(".mc-bar-name");
        const pills = [...bar.querySelectorAll(".mc-bar-pills .mc-pill")];
        return {
          height: bar.offsetHeight,
          cut: scrollWidth > clientWidth,
          pillRows: new Set(pills.map((pill) => pill.offsetTop)).size,
        };
      });
    const wide = await look();
    assert.deepEqual(wide, { height: wide.height, cut: false, pillRows: 1 });
    await resize(other, [800, 800]);
    assert.deepEqual(await look(), { ...wide, cut: true });
    await other.close();
  });

  await step("In one column the wiki still has its handle", async () => {
    await resize(page, [640, 900]);
    assert.equal(await page.getByRole("separator").count(), 1);
    const wiki = handle(page, "Resize the reading panel");
    await wiki.scrollIntoViewIfNeeded();
    assert.equal((await wiki.boundingBox()).height, 9);
    const [, before] = await sizes(page);
    await drag(page, "Resize the reading panel", 0, 100);
    near([(await sizes(page))[1]], [before - 100], "dragged 100 px down, the wiki is");
    await wiki.dblclick();
    await resize(page, LARGE);
  });

  await step("The sizes are kept between visits", async () => {
    for (const [name, dx, dy] of HANDLES) await drag(page, name, dx * 70, dy * 40);
    const before = await sizes(page);
    await open(page, origin, 100);
    near(await sizes(page), before, "after a new visit, the panes are");
  });

  await step("The editor is drawn right while it is resized, and nothing is selected", async () => {
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    const code = Array.from({ length: 120 }, (_, i) => `line_${i + 1} = ${i + 1}`).join("\n");
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document
        .querySelector(".cm-content")
        .dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true }));
    }, code);
    await page.keyboard.press("Control+Home");
    const check = async (when) => {
      // It measures in the frame after the change.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      const { missing, apart } = await page.evaluate(drawn);
      assert(missing < 1, `${when}: ${missing} px of the editor are empty`);
      assert(apart < 1, `${when}: a line and its number are ${apart} px apart`);
    };
    for (const [name, dx, dy] of HANDLES) {
      for (const way of [FAR, -FAR, 80]) {
        await drag(page, name, dx * way, dy * way, () => check(`${name} held at ${way}`));
        await check(`${name} let go at ${way}`);
        const [selected, focused] = await page.evaluate(() => [
          String(getSelection()),
          document.activeElement.className,
        ]);
        assert.equal(selected, "", `${name}: dragging selected text`);
        assert.match(focused, /cm-content/, `${name}: dragging took the focus from the editor`);
      }
    }
    // A press finds the line that is drawn under it.
    const line = page.locator(".cm-line", { hasText: /^line_3 = 3$/ });
    await line.click();
    await page.getByText(/^Line 3, column/).waitFor();
  });
} finally {
  await browser?.close();
  await stop();
}
console.log("\nResizing passed.");
