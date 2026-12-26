/*
 * Takes the README's screenshots (docs/assets/) from the real app, so that they can be taken again
 * when a screen changes.
 *
 *   (cd ui && npm ci && npm run build) && cargo build --release --locked -p morecode
 *   npm run screenshots --prefix desktop
 *   npm run screenshots --prefix desktop -- --only problems,wiki   # some of them
 *   npm run screenshots --prefix desktop -- --keep                # on the data of the last time
 *
 * It starts `morecode serve` on a data folder of its own, `.dev-home/screenshots/`, emptied first,
 * and never on yours. The progress in the pictures is real submissions, judged here: the packs'
 * reference solutions, and the wrong ones below. Only their dates are made up, spread over the weeks
 * before, as nobody solves 60 problems in a minute.
 *
 * Needs the bundled runtime (scripts/fetch-runtime.sh), ImageMagick (`magick`) and Chrome, or the
 * Chromium that MORECODE_E2E_BROWSER names. MORECODE_BIN is the binary, if not the release build's.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";

const { values: options } = parseArgs({
  options: { keep: { type: "boolean" }, only: { type: "string" } },
});
const only = options.only?.split(",");

const repo = resolve(import.meta.dirname, "../..");
const assets = join(repo, "docs/assets");
const work = join(repo, ".dev-home/screenshots");
const home = join(work, "home");
const binary = process.env.MORECODE_BIN ?? join(repo, "target/release/morecode");
const env = {
  ...process.env,
  MORECODE_HOME: home,
  MORECODE_PACKS: join(repo, "packs"),
  MORECODE_RUNTIME: join(repo, "runtime"),
  MORECODE_UPDATES: "off",
};

const VIEWPORT = { width: 1280, height: 800 };
const SCALE = 2;
/** Each theme's suffix in the file names, and the line around its pictures: a white page has none. */
const THEMES = { light: ["", "#d1d9e0"], dark: ["-dark", "#3d444d"] };
const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60;

// ---------------------------------------------------------------------------------------------
// The progress in the pictures

/** How many problems of each topic are solved, from its first, and over which days before today. */
const SOLVED = [
  ["Arrays & Hashing", 10, 41, 34],
  ["Two Pointers", 6, 33, 29],
  ["Stack", 7, 28, 24],
  ["Sliding Window", 4, 23, 12],
  ["Binary Search", 5, 20, 15],
  ["Linked List", 7, 14, 9],
  // The last days are one solve each, to today: Home shows a streak.
  ["Trees", 6, 7, 2],
  ["Tries", 1, 1, 1],
  ["Heap / Priority Queue", 1, 0.05, 0.05],
];

/** The topics whose lessons are read: with all their problems solved, the first three are Done. */
const READ = ["Arrays & Hashing", "Two Pointers", "Stack", "Sliding Window", "Binary Search"];

/** The system design parts read, from the start of Foundations. */
const SD_READ = [
  "foundations",
  "networking",
  "api-design",
  "data-modeling",
  "database-indexing",
  "caching-basics",
];

const STARRED = ["longest-substring", "lru-cache", "3sum", "trapping-rain-water", "car-fleet"];

/** The problem of the pictures. Its first try forgets that the window's start never goes back. */
const PROBLEM = "longest-substring";
const BUGGY = `from collections import Counter


class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        last = {}  # letter -> where we last saw it
        left = best = 0
        for right, letter in enumerate(s):
            if letter in last:
                left = last[letter] + 1
            last[letter] = right
            best = max(best, right - left + 1)
        return best
`;
const FIXED = `class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        last = {}  # letter -> where we last saw it
        left = best = 0
        for right, letter in enumerate(s):
            if letter in last:
                left = max(left, last[letter] + 1)
            last[letter] = right
            best = max(best, right - left + 1)
        return best
`;

/** Tries that fail, as [problem, days before today, code]: these problems stay "attempted". */
const FAILED = [
  [
    "minimum-window-substring",
    11.5,
    `class Solution:
    def minWindow(self, s: str, t: str) -> str:
        for size in range(len(t), len(s) + 1):
            for start in range(len(s) - size + 1):
                window = s[start : start + size]
                if set(t) <= set(window):
                    return window
        return ""
`,
  ],
  [
    "median-of-two-sorted-arrays",
    14.5,
    `class Solution:
    def findMedianSortedArrays(self, nums1: list[int], nums2: list[int]) -> float:
        merged = sorted(nums1 + nums2)
        return float(merged[len(merged) // 2])
`,
  ],
  [
    "coin-change",
    1.4,
    `class Solution:
    def coinChange(self, coins: list[int], amount: int) -> int:
        count = 0
        for coin in sorted(coins, reverse=True):
            count += amount // coin
            amount %= coin
        return count if amount == 0 else -1
`,
  ],
];

/** Earlier solves of the problem of the pictures, as [days before today, minutes, seconds]. */
const EARLIER = [
  [22.9, 31, 40],
  [16.2, 22, 5],
  [7.4, 18, 8],
];

/** Runs a command of the CLI and gives its `--json` answer; a submit that fails answers too. */
function cli(args, input = "") {
  try {
    return JSON.parse(
      execFileSync(binary, [...args, "--json"], { env, input, maxBuffer: 1 << 28 }).toString(),
    );
  } catch (error) {
    if (error.status === 2) return JSON.parse(error.stdout.toString());
    throw error;
  }
}

/** The submissions to make, oldest first. */
function history() {
  const pack = (slug) =>
    ["starter", "neetcode-150"]
      .map((name) => join(repo, "packs", name, "problems", slug, "reference.py"))
      .find(existsSync);
  const topics = new Map(cli(["path"]).topics.map((topic) => [topic.name, topic.problems]));
  const skip = new Set([PROBLEM, ...FAILED.map(([slug]) => slug)]);
  const entries = FAILED.map(([slug, days, code]) => ({ slug, days, code }));
  for (const [topic, count, from, to] of SOLVED) {
    const slugs = topics.get(topic).map((problem) => problem.slug);
    const solved = slugs.filter((slug) => !skip.has(slug)).slice(0, count);
    assert.equal(solved.length, count, `${topic} has ${solved.length} problems to solve`);
    solved.forEach((slug, i) => {
      const days = from - ((from - to) * i) / Math.max(1, count - 1);
      // Some time to solve each, the same every time the pictures are taken.
      const elapsed = 9 * MINUTE + ((i * 7 + slug.length * 41) % 29) * 47;
      entries.push({ slug, days, elapsed, file: pack(slug) });
    });
  }
  entries.push({ slug: PROBLEM, days: 22.91, code: BUGGY });
  for (const [days, minutes, seconds] of EARLIER) {
    entries.push({ slug: PROBLEM, days, elapsed: minutes * MINUTE + seconds, file: pack(PROBLEM) });
  }
  return entries.sort((a, b) => b.days - a.days);
}

/** Submits the history, and gives each submission its date once the server has stopped. */
async function seed() {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(home, { recursive: true });
  const server = await serve();
  const dates = [];
  const now = Date.now();
  try {
    for (const { slug, days, code, file, elapsed } of history()) {
      const args = ["submit", slug, file ?? "-", ...(elapsed ? ["--elapsed", `${elapsed}`] : [])];
      const { verdict } = cli(args, code).finished;
      assert.equal(verdict === "accepted", Boolean(elapsed), `${slug}: ${verdict}`);
      dates.push(Math.round(now - days * DAY));
      console.log(`  ${slug}: ${verdict}`);
    }
    for (const slug of STARRED) cli(["star", slug]);
    for (const topic of cli(["path"]).topics.filter(({ name }) => READ.includes(name))) {
      for (const part of topic.lesson?.parts ?? []) cli(["wiki", "read", part.slug]);
    }

    // System design: six parts of Foundations read, 12 cards known, 3 due, two quizzes passed.
    for (const slug of SD_READ) cli(["wiki", "read", slug]);
    const session = cli(["study", "foundations", "--all"]);
    const wrong = new Set([2, 7, 11]);
    session.cards.slice(0, 15).forEach((card, at) => {
      cli(["study", "answer", `${session.id}`, card.id, wrong.has(at) ? "wrong" : "right"]);
    });
    for (const [quiz, letters] of [
      ["foundations-networking", "bcadb"],
      ["foundations-caching", "acbda"],
    ]) {
      const { attempt } = cli(["quiz", "take", quiz, letters]);
      assert.equal(attempt.score, 5, `${quiz}: ${attempt.score} of 5`);
    }
    console.log(
      "  system design: 6 of 11 parts read, 12 of 50 cards known, 3 due, 2 quizzes passed",
    );
  } finally {
    await server.stop();
  }

  const db = new DatabaseSync(join(home, "morecode.db"));
  const rows = db.prepare("SELECT id FROM submissions ORDER BY id").all();
  assert.equal(rows.length, dates.length);
  const date = db.prepare("UPDATE submissions SET created_at = ? WHERE id = ?");
  for (const [i, { id }] of rows.entries()) date.run(dates[i], id);
  db.exec(`UPDATE progress SET solved_at = (SELECT min(created_at) FROM submissions
    WHERE slug = progress.slug AND mode = 'submit' AND verdict = 'accepted')
    WHERE solved_at IS NOT NULL`);
  db.close();
}

// ---------------------------------------------------------------------------------------------
// The server and the pictures

async function serve() {
  const server = spawn(binary, ["serve"], { env, stdio: ["ignore", "pipe", "ignore"] });
  const ended = new Promise((done) => server.once("exit", done));
  const address = await new Promise((found, failed) => {
    createInterface({ input: server.stdout }).on("line", (line) => {
      const url = line.match(/^MoreCode is serving (\S+)/)?.[1];
      if (url) found(url);
    });
    ended.then(() => failed(new Error("morecode serve ended")));
  });
  const stop = () => {
    server.kill("SIGTERM");
    return ended;
  };
  return { address, stop };
}

const border = (line) => ["-bordercolor", line, "-border", `${SCALE}`];

/** 256 colours are plenty for a screen of text, and a third of the size. */
function save(name, line, png) {
  const file = join(assets, `${name}.png`);
  const colours = ["+dither", "-colors", "256"];
  execFileSync("magick", ["png:-", ...border(line), "-strip", ...colours, `PNG8:${file}`], {
    input: png,
  });
  console.log(`  ${name}.png  ${Math.round(statSync(file).size / 1024)} KB`);
}

/** An endless GIF of the frames, each [png, seconds]. */
function animate(name, line, frames) {
  const file = join(assets, `${name}.gif`);
  const inputs = frames.flatMap(([png, seconds], i) => {
    const frame = join(work, `${name}-${i}.png`);
    writeFileSync(frame, png);
    return ["-delay", `${seconds * 100}`, frame];
  });
  const colours = ["+dither", "-colors", "256", "+remap", "-layers", "OptimizeTransparency"];
  execFileSync("magick", [...inputs, ...border(line), "-strip", "-loop", "0", ...colours, file]);
  console.log(`  ${name}.gif  ${Math.round(statSync(file).size / 1024)} KB`);
}

const wanted = (name) => !only || only.includes(name);

/** Takes the focus away, so that no picture shows its ring. */
const blur = (page) => page.evaluate(() => document.activeElement?.blur());

/** A picture of the window, or of the part `clip` says, in each theme, under `name`. */
async function shoot(page, name, clip) {
  await blur(page);
  for (const [colorScheme, [suffix, line]] of Object.entries(THEMES)) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.waitForTimeout(400);
    save(`${name}${suffix}`, line, await page.screenshot({ animations: "disabled", clip }));
  }
}

async function pictures(context, origin) {
  const open = async (hash, before = async () => {}) => {
    const page = await context.newPage();
    await before(page);
    await page.goto(`${origin}/#${hash}`);
    await page.evaluate(() => document.fonts.ready);
    return page;
  };

  if (wanted("home")) {
    const page = await open("/today");
    await page.getByRole("heading", { name: "Due for review" }).waitFor();
    await page.locator(".mc-spin").first().waitFor({ state: "detached" });
    await shoot(page, "home");
    await page.close();
  }

  if (wanted("problems")) {
    const page = await open("/problems?set=blind-75");
    await page.locator(".mc-row").first().waitFor();
    // Down to where solved, attempted and not started problems meet.
    await page.getByRole("link", { name: "Contains Duplicate" }).hover();
    await page.mouse.wheel(0, 36 * 16);
    await page.mouse.move(640, 8);
    await shoot(page, "problems");
    await page.close();
  }

  if (wanted("learn")) {
    const page = await open("/learn");
    await page.locator(".mc-learn-list a").first().waitFor();
    await shoot(page, "learn");
    await page.close();
  }

  if (wanted("sd-lesson")) {
    const page = await open("/sd/learn/foundations/caching-basics");
    await page.getByRole("navigation", { name: "Parts" }).waitFor();
    await page.locator(".mc-lesson-body .mc-md").waitFor();
    await shoot(page, "system-design-lesson");
    await page.close();
  }

  if (wanted("sd-cards")) {
    // The topic open into its parts, each with its cards and its quiz.
    const page = await open("/cards?topic=foundations");
    await page.getByRole("tab", { name: /^Cards & quizzes/, selected: true }).waitFor();
    await page.getByRole("link", { name: "Quiz: Caching, best 5 of 5" }).waitFor();
    await shoot(page, "system-design-cards");
    await page.close();
  }

  if (wanted("sd-quiz")) {
    const page = await open("/quiz/foundations-caching");
    await page.getByRole("radiogroup", { name: "Choices" }).waitFor();
    await page.keyboard.press("a");
    await page.keyboard.press("Enter");
    await page.getByText(/^Right\.$/).waitFor();
    await shoot(page, "system-design-quiz");
    await page.close();
  }

  if (wanted("de-lesson")) {
    const page = await open("/subjects/data-engineering/learn/data-modeling/grain-and-star-schema");
    await page.getByRole("navigation", { name: "Parts" }).waitFor();
    await page.locator(".mc-lesson-body .mc-md").waitFor();
    await shoot(page, "data-engineering-lesson");
    await page.close();
  }

  if (wanted("wiki")) {
    const page = await open("/wiki/variable-window");
    const player = page
      .locator("figure")
      .filter({ has: page.getByRole("slider") })
      .first();
    await player.waitFor();
    const steps = Number(await player.getByRole("slider").getAttribute("max")) + 1;
    const step = (n) => player.getByRole("slider").fill(`${n}`);
    for (const [colorScheme, [suffix, line]] of Object.entries(THEMES)) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const frames = [];
      for (let n = 0; n < steps; n += 1) {
        await step(n);
        await blur(page);
        await page.waitForTimeout(200);
        frames.push([await page.screenshot({ animations: "disabled" }), n + 1 < steps ? 1.8 : 4]);
      }
      animate(`wiki${suffix}`, line, frames);
    }
    await page.close();
  }

  if (wanted("solve")) await solve(open);
}

/** One sitting on the problem: some reading, a Submit that fails, the fix, and the history. */
async function solve(open) {
  const sitting = 14 * MINUTE + 2;
  const stuck = 8 * MINUTE + 47;
  const found = 11 * MINUTE + 20;
  // The page's clock starts that long ago and is moved on, so that the timer has something to say.
  const page = await open(`/problems/${PROBLEM}`, (p) =>
    p.clock.install({ time: Date.now() - sitting * 1000 }),
  );
  const editor = page.getByRole("textbox", { name: "Code" });
  const result = page.getByRole("region", { name: "Console" });
  const verdict = (text) => result.locator("strong", { hasText: text }).waitFor();
  const write = async (code) => {
    await editor.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(code);
    await page.waitForTimeout(1500); // the draft is saved and ruff has answered
  };
  const passTo = async (seconds) => {
    const [minutes, rest] = (await page.getByRole("timer").textContent()).split(":").map(Number);
    await page.clock.fastForward((seconds - minutes * MINUTE - rest) * 1000);
  };

  await editor.waitFor();
  await page.getByRole("button", { name: "Start the timer" }).click();
  await write(BUGGY);
  await passTo(stuck);
  // Alt+W opens the problem's first page beside it; the page leads on to the part that fits.
  await page.keyboard.press("Alt+W");
  await page
    .getByRole("region", { name: "Reading" })
    .getByRole("link", { name: "Variable window" })
    .first()
    .click();
  await page.getByRole("slider", { name: "Step" }).first().fill("5");
  await shoot(page, "wiki-beside");
  await page.getByRole("button", { name: "Close the reading panel" }).click();
  await page.getByRole("tabpanel", { name: "Question" }).evaluate((pane) => pane.scrollTo(0, 0));

  await passTo(found);
  const submit = () => page.getByRole("button", { name: "Submit", exact: true }).click();
  await submit();
  await verdict(/^Wrong Answer$/i);
  await shoot(page, "failed");

  await write(FIXED);
  await passTo(sitting);
  await submit();
  await verdict(/^Accepted$/);
  await shoot(page, "accepted");

  await page.getByRole("tab", { name: "Submissions" }).click();
  await page.locator(".mc-solve-times").getByText("best", { exact: true }).waitFor();
  // The panel alone, down to the comparison with the reference solution.
  const { x, y, width } = await page.getByRole("region", { name: "Problem" }).boundingBox();
  const last = await page.getByText(/^Your best accepted run takes/).boundingBox();
  await shoot(page, "history", { x, y, width, height: last.y + last.height + 16 - y });
  await page.close();
}

if (!options.keep) {
  console.log("Seeding the data folder");
  await seed();
}
mkdirSync(assets, { recursive: true });
const server = await serve();
const executablePath = process.env.MORECODE_E2E_BROWSER || undefined;
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: "chrome" });
try {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    locale: "en-GB",
  });
  // The token becomes a cookie here, so no later address holds it.
  const first = await context.newPage();
  await first.goto(server.address);
  await first.close();
  await pictures(context, new URL(server.address).origin);
} finally {
  await browser.close();
  await server.stop();
}
