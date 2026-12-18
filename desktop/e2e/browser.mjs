/*
 * Step 10 of the wave 1 script in docs/plan.md: a server serves the same app to a browser.
 *
 * - `MORECODE_E2E_URL` is the address the server printed, token included: the Docker image's, in
 *   the release job.
 * - Without it, `morecode serve` (`MORECODE_BIN`) is started on a new data directory and its address
 *   used: what `scripts/e2e.sh` checks on every change.
 *
 * The browser is Chrome (`channel: "chrome"`), or the one `MORECODE_E2E_BROWSER` names.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { serve, step } from "./support.mjs";

const repo = resolve(import.meta.dirname, "../..");
const executablePath = process.env.MORECODE_E2E_BROWSER || undefined;

const TITLE = "Two Sum";
const code = readFileSync(resolve(repo, "packs/starter/problems/two-sum/reference.py"), "utf8");

const own = process.env.MORECODE_E2E_URL ? null : await serve();
const address = own?.address ?? process.env.MORECODE_E2E_URL;

// Everything after the server starts is inside the `try`, so that none of it leaves one running.
let browser = null;
try {
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: "chrome" }),
  });
  const page = await browser.newPage();
  const offsite = [];
  const origin = new URL(address).origin;
  page.on("request", (request) => {
    if (!request.url().startsWith(origin) && !/^(data|blob):/.test(request.url())) {
      offsite.push(request.url());
    }
  });

  await step("10. The server serves the same app in a browser", async () => {
    await page.goto(address);
    // The token became a cookie, and left the address.
    assert(!page.url().includes("token="), page.url());
    // The app opens on Today.
    await page.getByRole("heading", { name: "Today" }).waitFor();
    await page.getByRole("heading", { name: "Due for review" }).waitFor();
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Problems" })
      .click();
    await page.getByRole("heading", { name: "Problems" }).first().waitFor();
    await page.locator(".mc-row").first().waitFor();
    // An address edited by hand, as in the address bar, is followed with no reload (#335).
    const difficulty = page.getByRole("combobox", { name: "Difficulty" });
    await page.evaluate(() => {
      location.hash = "#/problems?difficulty=hard";
    });
    await page.waitForFunction(
      () => document.querySelector(".mc-filters select option[value=hard]:checked") !== null,
    );
    await page.evaluate(() => {
      location.hash = "#/problems";
    });
    await page.waitForFunction(
      () => document.querySelector(".mc-filters select option[value=hard]:checked") === null,
    );
    assert.equal(await difficulty.inputValue(), "");
    await page.getByRole("searchbox", { name: "Search problems" }).fill(TITLE);
    await page.getByRole("link", { name: TITLE, exact: true }).click();

    const editor = page.getByRole("textbox", { name: "Code" });
    await editor.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(code);
    await page.getByRole("button", { name: "Run", exact: true }).click();
    const result = page.getByRole("region", { name: "Console" });
    await result.locator("strong", { hasText: /^Accepted$/ }).waitFor({ timeout: 60_000 });
    assert.match(await result.textContent(), /Run · (\d+) of \1 cases correct/);
    assert.deepEqual(offsite, []);
  });
  console.log("\nStep 10 passed.");
} finally {
  await browser?.close();
  await own?.stop();
}
