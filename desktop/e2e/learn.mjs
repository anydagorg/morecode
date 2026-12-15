/*
 * Learn with two subjects, in a browser: a debug build (`MORECODE_DEV_BIN`) loads the development
 * pack of `testdata/dev-packs/`, so it teaches System design beside Algorithms. Its cards switch the
 * subject, and a lesson opens with its drawing. A release build has one subject and no cards:
 * wave1.mjs checks that on the binary a package ships.
 *
 * The browser is Chrome (`channel: "chrome"`), or the one `MORECODE_E2E_BROWSER` names.
 * `scripts/e2e.sh` builds the debug binary and runs this on every change.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve, step } from "./support.mjs";

const binary = process.env.MORECODE_DEV_BIN;
assert(binary, "set MORECODE_DEV_BIN to a debug build of morecode, or run scripts/e2e.sh");
const executablePath = process.env.MORECODE_E2E_BROWSER || undefined;

const { address, stop } = await serve(binary);
let browser = null;
try {
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: "chrome" }),
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  await step(
    "A debug build's Learn has two subjects; a card switches, a lesson opens",
    async () => {
      await page.goto(address);
      await page.locator(".mc-row").first().waitFor();
      await page.getByRole("link", { name: "Learn" }).click();
      await page.getByRole("heading", { level: 1, name: "Learn" }).waitFor();
      const cards = page.getByRole("group", { name: "Subjects" }).getByRole("button");
      assert.deepEqual(
        (await cards.allTextContents()).map((text) => text.split(/\d/)[0]),
        ["Algorithms", "System design"],
      );
      const algorithms = cards.filter({ hasText: "Algorithms" });
      const design = cards.filter({ hasText: "System design" });
      assert.equal(await algorithms.getAttribute("aria-pressed"), "true");
      await page.getByRole("heading", { level: 2, name: "Topics, in roadmap order" }).waitFor();

      await design.click();
      await page.getByRole("heading", { level: 2, name: "Foundations" }).waitFor();
      assert.equal(await design.getAttribute("aria-pressed"), "true");
      const lessons = page.locator(".mc-learn-table tbody tr");
      await lessons.nth(1).waitFor();
      assert.deepEqual(await page.locator(".mc-learn-name").allTextContents(), [
        "Requirements",
        "Caching",
      ]);

      await page.getByRole("button", { name: "Roadmap", exact: true }).click();
      await page.getByRole("link", { name: /^Caching, / }).waitFor();
      await page.getByRole("button", { name: "List", exact: true }).click();

      await page.getByRole("link", { name: "Caching", exact: true }).click();
      await page.getByRole("heading", { level: 1, name: "Caching" }).waitFor();
      assert.match(page.url(), /#\/learn\/caching$/);
      await page.getByRole("figure", { name: /A read that the cache answers/ }).waitFor();
      // The pages beside it are its subject's alone.
      const index = page.getByRole("navigation", { name: "Wiki pages" });
      assert.deepEqual(
        (await index.getByRole("button").allTextContents()).map((text) => text.replace(/\d.*/, "")),
        ["Requirements", "Caching"],
      );
    },
  );
} finally {
  await browser?.close();
  await stop();
}
