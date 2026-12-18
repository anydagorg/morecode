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
import { serve, step, until } from "./support.mjs";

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

  // Issue #352: the data leaves the app, goes, and comes back, all from the Settings page.
  await step("11. Export, reset and import, from the Settings page of a browser", async () => {
    const draftCode = async () =>
      (await (await page.request.get(`${origin}/api/drafts/two-sum`)).json()).code;
    // The editor saves a moment after the last key.
    await until("the draft to be saved", async () => (await draftCode()) === code);

    await page.goto(`${origin}/#/settings`);
    await page.getByRole("heading", { level: 1, name: "Settings" }).waitFor();
    const main = page.getByRole("main");
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15_000 }),
      main.getByRole("button", { name: "Export…" }).click(),
    ]).catch(async (failure) => {
      throw new Error(
        `Export gave no download (${failure.message}); the page is at ${page.url()} and says: ${(await main.textContent()).slice(0, 300)}`,
      );
    });
    assert.match(download.suggestedFilename(), /^morecode-backup-\d{4}-\d{2}-\d{2}\.db$/);
    const saved = await download.path();
    assert(readFileSync(saved).subarray(0, 15).toString() === "SQLite format 3", "not a database");

    // Reset asks for the word, and clears the draft.
    await main.getByRole("button", { name: "Reset progress" }).click();
    const reset = page.getByRole("dialog", { name: "Reset all progress?" });
    const confirm = reset.getByRole("button", { name: "Reset progress" });
    assert(await confirm.isDisabled(), "Reset can be pressed before the word is typed");
    await reset.getByLabel("Type RESET to confirm").fill("RESET");
    await confirm.click();
    await main.getByRole("status").filter({ hasText: "All progress is cleared" }).waitFor();
    assert.notEqual(await draftCode(), code, "the draft is still there after a reset");

    // Import takes the exported file back.
    await main.getByLabel("Backup file to import").setInputFiles(saved);
    const replace = page.getByRole("dialog", { name: "Replace your progress with this file?" });
    await replace.getByRole("button", { name: "Replace my progress" }).click();
    await main.getByRole("status").filter({ hasText: "Imported" }).waitFor();
    assert.equal(await draftCode(), code, "the draft did not come back");

    // A file that is no backup is refused, and nothing changes.
    await main.getByLabel("Backup file to import").setInputFiles({
      name: "notes.db",
      mimeType: "application/vnd.sqlite3",
      buffer: Buffer.from("not a database"),
    });
    await replace.getByRole("button", { name: "Replace my progress" }).click();
    // The question closes, and the page says what is wrong with the file.
    await main
      .getByRole("alert")
      .filter({ hasText: /backup/i })
      .waitFor();
    assert.equal(await page.locator("dialog[open]").count(), 0, "the question stayed open");
    assert.equal(await draftCode(), code, "a refused file changed the data");
    assert.deepEqual(offsite, []);
  });
  console.log("\nStep 11 passed.");
} finally {
  await browser?.close();
  await own?.stop();
}
