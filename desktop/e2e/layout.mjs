/*
 * The window never scrolls, only the boxes inside it do (docs/architecture/ui.md, "What may
 * scroll"). jsdom has no layout, so this is checked here: each screen is opened in a small window
 * and walked through sizes and the jumps between them, at three text sizes, with everything in it
 * scrolled to its end at each one. The Settings page is walked too, with Advanced open and with the
 * questions that Import and Reset ask; in Chrome, a problem that was left comes back as it was. In
 * every list a name is whole and nothing of a row is outside it, with names longer than any of the
 * packs' too (C1).
 *
 * It runs in Chrome, or the browser that `MORECODE_E2E_BROWSER` names, on a `morecode serve` of its
 * own, then in the Electron shell. `MORECODE_BIN` is the binary, with `packs/` beside it or a debug
 * one; `MORECODE_E2E_DISPLAY` is as in wave1.mjs. `scripts/e2e.sh` runs it on every change.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron, chromium } from "playwright-core";
import { serve, step, withSystemDesign } from "./support.mjs";

const executablePath = process.env.MORECODE_E2E_BROWSER || undefined;

/** Where a screen is opened: the document must not be scrolled even before anything is resized. */
const FIRST = [1280, 600];
/** Small to large and back, over the 760 px where a screen goes to one column. */
const SIZES = [
  [2560, 1400],
  [1280, 700],
  [640, 700],
  [2560, 700],
  [759, 900],
  [760, 900],
  [400, 400],
  [1280, 1400],
  [800, 560],
  // A short window: the sidebar names places only, so it fits (B12).
  [1280, 460],
];
const TEXT = [100, 90, 150];

const lesson = (page) => page.locator(".mc-lesson-body .mc-md").waitFor();

/** The Settings page, open at a part of Advanced or not, shown by a heading it has. */
const settingsAt = (query, level, heading) => async (page) => {
  await page.getByRole("heading", { level, name: heading }).waitFor();
  // Advanced reads its parts when it opens: wait for the last of them.
  if (query) await page.getByRole("heading", { level: 3, name: "This machine" }).waitFor();
};

/** The question Reset asks, over the Settings page. */
const resetAsks = async (page) => {
  await page.getByRole("heading", { level: 2, name: "About" }).waitFor();
  await page.getByRole("button", { name: "Reset progress" }).click();
  await page.getByRole("dialog", { name: "Reset all progress?" }).waitFor();
};

/** The question Import asks, over the Settings page, for a file picked. */
const importAsks = async (page) => {
  await page.getByRole("heading", { level: 2, name: "About" }).waitFor();
  await page.getByLabel("Backup file to import").setInputFiles({
    name: "a-backup-with-a-rather-long-name-to-see-how-the-question-wraps-it-up-in-a-small-window.db",
    mimeType: "application/vnd.sqlite3",
    buffer: Buffer.from("SQLite format 3\0"),
  });
  await page.getByRole("dialog", { name: "Replace your progress with this file?" }).waitFor();
};
const SCREENS = [
  ["today", "/today", (page) => page.getByRole("heading", { name: "Due for review" }).waitFor()],
  ["the problems", "/problems", (page) => page.locator(".mc-row").first().waitFor()],
  ["the review queue", "/review", (page) => page.getByText(/^Nothing to review today\./).waitFor()],
  ...["Upcoming", "Mastered"].map((tab) => [
    `the review queue's ${tab} tab`,
    "/review",
    async (page) => {
      await page.getByRole("tab", { name: new RegExp(`^${tab}`) }).click();
      await page
        .getByRole("tabpanel")
        .getByRole("table")
        .or(page.locator(".mc-rv-empty"))
        .waitFor();
    },
  ]),
  ["the learning path", "/learn", (page) => page.locator(".mc-learn-row").nth(19).waitFor()],
  ["a lesson", "/learn/trees", lesson],
  // A wiki page's address leads to the part of its lesson that shows it.
  [
    "a part of a lesson, with visuals",
    "/wiki/from-both-ends",
    (page) => page.locator(".mc-lesson-body .mc-visual").first().waitFor(),
  ],
  ["a section of a lesson", "/wiki/topological-order#when-the-order-is-hidden", lesson],
  [
    "a problem's Lesson tab",
    "/problems/3sum",
    async (page) => {
      await page.locator(".mc-ws-title").waitFor();
      await page.getByRole("tab", { name: "Lesson" }).click();
      await page.locator(".mc-ws-lesson .mc-lesson-body .mc-md").waitFor();
    },
  ],
  ["a problem", "/problems/longest-substring", (page) => page.locator(".mc-ws-title").waitFor()],
  [
    "a problem with the wiki and the console open",
    "/problems/3sum",
    async (page) => {
      await page.locator(".mc-ws-title").waitFor();
      await page.keyboard.press("Alt+w");
      await page.locator(".mc-ws-wiki-body h1").waitFor();
      await page.getByRole("tab", { name: "Test cases", exact: true }).click();
    },
  ],
  ["the settings", "/settings", settingsAt(false, 2, "About")],
  // The desktop app's Updates: the browser gets it from the bridge below.
  ["the settings with Updates", "/settings", settingsAt(false, 2, "Updates")],
  [
    "the settings with Advanced open",
    "/settings?section=agents",
    settingsAt(true, 3, "Agents (MCP)"),
  ],
  [
    "the settings at This machine",
    "/settings?section=machine",
    settingsAt(true, 3, "This machine"),
  ],
  ["the question Reset asks", "/settings", resetAsks],
  ["the question Import asks", "/settings", importAsks],
  [
    "the jump box over the problems",
    "/problems",
    async (page) => {
      await page.locator(".mc-row").first().waitFor();
      await page.getByRole("button", { name: "Search", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Search", exact: true });
      await dialog.waitFor();
      await dialog.getByRole("combobox", { name: "Search", exact: true }).waitFor();
      await dialog.getByRole("option").first().waitFor();
      // With a word that lessons, their parts and problems all have: both groups, at every size.
      await dialog.getByRole("combobox", { name: "Search", exact: true }).fill("window");
      await dialog.getByText("Lessons", { exact: true }).waitFor();
      await dialog.getByText("Problems", { exact: true }).waitFor();
    },
  ],
];

/** A subject's row in the sidebar (C9). */
const subjectRow = (page, name) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });

/** The tab of a subject's page that is open. */
const openTab = (page, name) => page.getByRole("tab", { name, selected: true });

const DATA_ENGINEERING = "/subjects/data-engineering";
const MACHINE_LEARNING = "/subjects/machine-learning";
const STUDY = "/study/system-design/foundations?all=1";
const QUIZ = "/quiz/foundations-caching";
const DECK_CARDS = 50;
const QUIZ_QUESTIONS = 5;

/** Answers each card of the Foundations deck right, by the keyboard alone, to the summary. */
const endOfSession = async (page) => {
  for (let card = 0; card < DECK_CARDS; card += 1) {
    await page.getByRole("button", { name: /Show answer/ }).waitFor();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /I got it right/ }).waitFor();
    await page.keyboard.press("2");
  }
  await page.getByRole("heading", { level: 1, name: "Session complete" }).waitFor();
};

/** Answers the five questions of the Caching quiz (choice A each), by the keyboard alone, to the score. */
const endOfQuiz = async (page) => {
  for (let question = 1; question <= QUIZ_QUESTIONS; question += 1) {
    await page
      .locator(".mc-session-position", { hasText: `${question} of ${QUIZ_QUESTIONS}` })
      .waitFor();
    await page.keyboard.press("a");
    await page.keyboard.press("Enter");
    await page.getByText(/^(Right|Not quite)\.$/).waitFor();
    await page.keyboard.press("Enter");
  }
  await page.getByRole("heading", { level: 1, name: /^(Passed|Not passed yet)$/ }).waitFor();
};

/**
 * With System design, Data engineering and Machine learning installed the sidebar has a row for each
 * (C9), and their pages have places of their own (S3, S5).
 */
const LESSON_SUBJECTS = [
  [
    "today, with a row per subject",
    "/today",
    async (page) => {
      await subjectRow(page, "System design").waitFor();
      await subjectRow(page, "Data engineering").waitFor();
      await subjectRow(page, "Machine learning").waitFor();
    },
  ],
  ["System design's Learn", "/sd/learn", (page) => page.locator(".mc-learn-row").first().waitFor()],
  ["a System design lesson", "/sd/learn/foundations", lesson],
  ["a part of a System design lesson", "/sd/learn/foundations/networking", lesson],
  [
    // Foundations ends with The interview guide, which carries the whole topic's two rows (C11).
    "the last part of a System design lesson, with the whole topic",
    "/sd/learn/foundations/interview-guide",
    async (page) => {
      await lesson(page);
      await page.getByRole("region", { name: "The whole topic" }).waitFor();
      await page.getByRole("link", { name: /^Quizzes, / }).waitFor();
    },
  ],
  [
    // Opened at a topic, which is then open and stays so for the walks after this one (C4).
    "Cards & quizzes, opened at a topic",
    "/cards?topic=foundations",
    async (page) => {
      await openTab(page, /^Cards & quizzes/).waitFor();
      await page.getByRole("button", { name: "Hide the parts of Foundations" }).waitFor();
      await page
        .getByRole("link", { name: /^Quiz: / })
        .nth(9)
        .waitFor();
    },
  ],
  // Data engineering has seven topics, each a group of its own.
  [
    "Data engineering's Learn",
    `${DATA_ENGINEERING}/learn`,
    (page) => page.locator(".mc-learn-row").nth(6).waitFor(),
  ],
  [
    "a part of a Data engineering lesson",
    `${DATA_ENGINEERING}/learn/quality-and-operations/data-platform-cost`,
    lesson,
  ],
  ["a data case study", `${DATA_ENGINEERING}/learn/case-studies/design-clickstream`, lesson],
  // Machine learning has a lesson with plots and formulas.
  [
    "Machine learning's Learn",
    `${MACHINE_LEARNING}/learn`,
    (page) => page.locator(".mc-learn-row").first().waitFor(),
  ],
  [
    "a part of a Machine learning lesson, with plots and formulas",
    `${MACHINE_LEARNING}/learn/foundations/linear-regression`,
    async (page) => {
      await lesson(page);
      await page.locator("math").first().waitFor();
    },
  ],
  [
    // A topic of one lesson is one row, which doesn't fold.
    "Machine learning's Cards & quizzes, opened at a topic",
    `${MACHINE_LEARNING}/cards?topic=foundations`,
    (page) => page.getByRole("link", { name: /^Foundations, flashcards, / }).waitFor(),
  ],
  [
    "Data engineering's Cards & quizzes, opened at a topic",
    `${DATA_ENGINEERING}/cards?topic=case-studies`,
    async (page) => {
      await page.getByRole("button", { name: "Hide the parts of Case studies" }).waitFor();
      await page
        .getByRole("link", { name: /^Quiz: / })
        .nth(7)
        .waitFor();
    },
  ],
  // A card session and a quiz are full screen under the problem's bar, with a box of their own that
  // scrolls in a short window (S10).
  ["a card session", STUDY, (page) => page.getByRole("button", { name: /Show answer/ }).waitFor()],
  [
    "a card's answer, with I got it wrong and I got it right",
    STUDY,
    async (page) => {
      await page.getByRole("button", { name: /Show answer/ }).click();
      await page.getByRole("button", { name: /I got it right/ }).waitFor();
    },
  ],
  ["the end of a card session", STUDY, endOfSession],
  ["a quiz", QUIZ, (page) => page.getByRole("radiogroup", { name: "Choices" }).waitFor()],
  [
    "a quiz's answer, with why",
    QUIZ,
    async (page) => {
      await page.getByRole("radiogroup", { name: "Choices" }).waitFor();
      await page.keyboard.press("a");
      await page.keyboard.press("Enter");
      await page.getByText(/^(Right|Not quite)\.$/).waitFor();
    },
  ],
  ["the score of a quiz", QUIZ, endOfQuiz],
];

/** The part of the shell's bridge that the Settings screen asks, for a browser. */
function bridge() {
  const settings = { enabled: true, channel: "stable", forcedOff: false };
  window.morecodeDesktop = {
    version: 4,
    appVersion: "0.0.0",
    data: { saveBackup: async () => ({ ok: false, reason: "cancelled" }) },
    updates: {
      state: async () => ({ kind: "idle", checkedAt: null }),
      onState: () => () => {},
      settings: async () => settings,
    },
  };
}

/** Scrolls each box to its end, as a reader can, then the document, and says what is wrong. */
function faults() {
  const root = document.documentElement;
  const main = document.querySelector(".mc-main");
  const found = [];
  const expect = (what, is, should) => {
    if (Math.abs(is - should) > 1) found.push(`${what} is ${is}, not ${should}`);
  };
  expect("as it was left, the document's scroll", root.scrollTop, 0);
  const dialog = document.querySelector("dialog[open]");
  for (const box of document.querySelectorAll(".mc-main, .mc-main *, dialog, dialog *")) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowY)) box.scrollTop = box.scrollHeight;
  }
  root.scrollTop = root.scrollHeight;
  expect("the document's scroll", root.scrollTop, 0);
  expect("the document's height", root.scrollHeight, innerHeight);
  expect("the document's width", root.scrollWidth, innerWidth);
  // The sidebar, or a problem's bar, stays in view: from the top, and the sidebar to the bottom.
  const chrome = document.querySelector(".mc-sidebar, .mc-app-bar").getBoundingClientRect();
  expect("the sidebar's or the bar's top", chrome.top, 0);
  const sidebar = document.querySelector(".mc-sidebar");
  if (sidebar) {
    expect("the sidebar's bottom", sidebar.getBoundingClientRect().bottom, innerHeight);
    // Under 900 px it is the rail of icons.
    expect("the sidebar's width", chrome.width, innerWidth <= 900 ? 56 : chrome.width);
    expect("the screen's left", main.getBoundingClientRect().left, chrome.right);
    // It never scrolls, and Settings, at its foot, is in view, at any height (B12).
    expect("the height of what the sidebar scrolls", sidebar.scrollHeight, sidebar.clientHeight);
    const settings = sidebar.querySelector('a[title="Settings"]').getBoundingClientRect();
    if (settings.top < -1 || settings.bottom > innerHeight + 1) {
      found.push(`Settings is out of the window: ${settings.top}, ${settings.bottom}`);
    }
    const lit = sidebar.querySelectorAll("[aria-current]").length;
    if (lit > 1) found.push(`${lit} items of the sidebar are lit`);
    if (sidebar.querySelector("section, h2, ol")) found.push("the sidebar lists more than places");
  }
  expect("the screen's bottom", main.getBoundingClientRect().bottom, innerHeight);
  // From 760 px, in a window the desktop app can have, every screen has boxes of its own.
  if (innerWidth > 760 && innerHeight >= 560) {
    expect("the height of what .mc-main scrolls", main.scrollHeight, main.clientHeight);
  }
  // In a list no name is cut, and nothing of a row is outside it (docs/architecture/ui.md, "Lists").
  for (const list of document.querySelectorAll(".mc-list")) {
    expect("the width of what a list scrolls", list.scrollWidth, list.clientWidth);
    const { left } = list.getBoundingClientRect();
    const right = left + list.clientWidth;
    for (const name of list.querySelectorAll("td.mc-list-name")) {
      if (name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 1) {
        found.push(`a name is cut: ${name.textContent}`);
      }
    }
    for (const part of list.querySelectorAll("td.mc-list-end > *, td.mc-list-due > *")) {
      const box = part.getBoundingClientRect();
      if (box.left < left - 1 || box.right > right + 1) {
        found.push(`"${part.textContent || part.ariaLabel}" is out of its list`);
      }
    }
  }
  if (dialog) {
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    if (left < -1 || top < -1 || right > innerWidth + 1 || bottom > innerHeight + 1) {
      found.push(`the dialog is out of the window: ${left}, ${top}, ${right}, ${bottom}`);
    }
    if (dialog.classList.contains("mc-jump")) {
      const list = dialog.querySelector(".mc-jump-list");
      expect("the width of what the jump box scrolls", list.scrollWidth, list.clientWidth);
      const field = dialog.querySelector(".mc-jump-field").getBoundingClientRect();
      if (field.left < -1 || field.right > innerWidth + 1) {
        found.push("the jump box's search field is out of the window");
      }
    } else {
      expect("the width of the dialog's contents", dialog.scrollWidth, dialog.clientWidth);
      for (const control of dialog.querySelectorAll("button, input")) {
        const box = control.getBoundingClientRect();
        if (box.left < left - 1 || box.right > right + 1)
          found.push("a control is cut by the dialog");
      }
    }
  }
  root.scrollTop = 0;
  return found;
}

/** Walks every screen of `page` through the sizes. `resize` gives the window's inside a size. */
async function walk(page, origin, resize, screens = SCREENS, { texts = TEXT, sizes = SIZES } = {}) {
  const wrong = [];
  for (const text of texts) {
    await page.evaluate(async (app_text_percent) => {
      const saved = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ app_text_percent }),
      });
      if (!saved.ok) throw new Error(await saved.text());
    }, text);
    for (const [name, path, opened] of screens) {
      await resize(...FIRST);
      await page.goto(`${origin}/#${path}`);
      // The same document otherwise, with the last screen's state.
      await page.reload();
      await page.waitForFunction(
        (scale) => document.documentElement.style.getPropertyValue("--mc-text-scale") === scale,
        String(text / 100),
      );
      await opened(page);
      for (const [width, height] of [FIRST, ...sizes]) {
        await resize(width, height);
        await page.waitForFunction(
          ([w, h]) => innerWidth === w && innerHeight === h,
          [width, height],
        );
        for (const fault of await page.evaluate(faults)) {
          wrong.push(`${name}, text at ${text}%, ${width} × ${height}: ${fault}`);
        }
      }
    }
  }
  assert.equal(wrong.length, 0, `${wrong.length} faults:\n${wrong.join("\n")}`);
}

await step("The window never scrolls, in a browser", async () => {
  const { address, stop } = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const page = await browser.newPage();
    await page.addInitScript(bridge);
    await page.goto(address);
    await page.getByRole("heading", { name: "Due for review" }).waitFor();
    await walk(page, new URL(address).origin, (width, height) =>
      page.setViewportSize({ width, height }),
    );
  } finally {
    await browser?.close();
    await stop();
  }
});

await step("The window never scrolls, with System design installed too, in a browser", async () => {
  const packs = withSystemDesign();
  const { address, stop } = await serve({ MORECODE_PACKS: packs.dir });
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const page = await browser.newPage();
    await page.addInitScript(bridge);
    await page.goto(address);
    await subjectRow(page, "System design").waitFor();
    await walk(
      page,
      new URL(address).origin,
      (width, height) => page.setViewportSize({ width, height }),
      LESSON_SUBJECTS,
    );
  } finally {
    await browser?.close();
    await stop();
    packs.remove();
  }
});

/** Names longer than any in the packs, as other subjects bring them. */
const LONG = [
  "Designing a rate limiter for a multi-tenant API gateway at global scale",
  "Construct Binary Tree from Preorder and Inorder Traversal, once more",
];
const DECK = "Foundations of distributed systems, from networking to interview day";

/** Gives the lists long names, and a full queue to review, over what the server answers. */
async function withLongNames(page) {
  const rename = (from, items) =>
    items.map((one, at) => ({ ...one, title: LONG[(at + from) % LONG.length] }));
  const answer = (path, change) =>
    page.route(
      (url) => url.pathname === path,
      async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, json: await change(await response.json(), route) });
      },
    );
  await answer("/api/problems", (problems) => rename(0, problems));
  // Each is on its topic by the topic's name, as the path has it below.
  await answer("/api/quizzes", (quizzes) =>
    rename(0, quizzes).map((quiz) =>
      quiz.topic === "Foundations" ? { ...quiz, topic: DECK } : quiz,
    ),
  );
  await answer("/api/path", (path) => {
    if (path.topics[0]?.slug === "foundations") {
      Object.assign(path.topics[0], { name: DECK, known: 12, due: 5 });
    }
    return path;
  });
  await answer("/api/decks", (decks) =>
    decks.map((deck) => ({
      ...deck,
      name: deck.topic === "foundations" ? DECK : deck.name,
      parts: rename(0, deck.parts).map((part) => ({ ...part, due: 1 })),
    })),
  );
  await answer("/api/settings", (settings) => ({
    ...settings,
    open_decks: ["system-design/foundations"],
  }));
  await answer("/api/reviews", async (_, route) => {
    const api = async (path) =>
      (await route.fetch({ url: new URL(path, route.request().url()).href })).json();
    const review = (problem, more) => ({
      problem,
      state: "due",
      day: "2026-12-01",
      days: -20,
      step: 3,
      if_passed: { kind: "next_step", days: 30 },
      mastered_on: null,
      by_hand: false,
      started_at: null,
      solved_at: Date.UTC(2026, 9, 1),
      solve_time_seconds: null,
      struggles: [],
      ...more,
    });
    const problems = rename(0, await api("/api/problems"));
    const today = problems.slice(0, 5).map((one) => review(one));
    const deck = { ...(await api("/api/decks?subject=system-design"))[0], name: DECK, due: 15 };
    return {
      today,
      queue: [
        ...today.map((one) => ({ kind: "problem", ...one })),
        { kind: "deck", ...deck, answered_at: Date.UTC(2026, 9, 1) },
      ],
      due: 6,
      coming: problems.slice(5, 40).map((one) => review(one, { state: "coming", days: 3 })),
      mastered: problems
        .slice(40, 50)
        .map((one) => review(one, { state: "mastered", step: null, mastered_on: "2026-12-01" })),
    };
  });
}

const listTab = (name) => async (page) => {
  await page.getByRole("tab", { name }).click();
  await page.locator(".mc-list-table").waitFor();
};
const list = (page) => page.locator(".mc-list-table").waitFor();
/** The due list of Review and of Today has a list per subject, each under its label (C2, C12). */
const groups = async (page) => {
  await page.getByRole("heading", { name: "Algorithms · 5 problems" }).waitFor();
  await page.getByRole("heading", { name: "System design · 1 deck" }).waitFor();
  assert.equal(await page.locator(".mc-list-table").count(), 2);
};
const LISTS = [
  ["Today's due list", "/today", groups],
  ["Review's due list", "/review", groups],
  ["Review's Upcoming", "/review", listTab(/^Upcoming/)],
  ["Review's Mastered", "/review", listTab(/^Mastered/)],
  ["the problems", "/problems", list],
  ["the topics, their parts and their quizzes", "/cards", list],
];

/** The rows of each list as a screen reader has them, each row a list of [role, name]. */
async function accessibleLists(page) {
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send("Accessibility.getFullAXTree");
  await session.detach();
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const inside = (node) =>
    (node.childIds ?? [])
      .map((id) => byId.get(id))
      .filter(Boolean)
      .flatMap((child) => (child.ignored ? inside(child) : [child]));
  const text = (node) => node.name?.value || inside(node).map(text).join(" ").trim();
  const rowsIn = (node) =>
    inside(node).flatMap((child) => (child.role?.value === "row" ? [child] : rowsIn(child)));
  return nodes
    .filter((node) => !node.ignored && node.role?.value === "table")
    .map((table) =>
      rowsIn(table).map((row) => inside(row).map((cell) => [cell.role.value, text(cell)])),
    );
}

await step("A list never cuts a long name, and its two lines keep their columns", async () => {
  const packs = withSystemDesign();
  const { address, stop } = await serve({ MORECODE_PACKS: packs.dir });
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const page = await browser.newPage();
    await page.addInitScript(bridge);
    await page.goto(address);
    await subjectRow(page, "System design").waitFor();
    await withLongNames(page);
    const { origin } = new URL(address);
    const resize = (width, height) => page.setViewportSize({ width, height });
    const sizes = [1280, 1180, 1110, 1000, 860, 800, 720, 640, 480].map((width) => [width, 700]);
    await walk(page, origin, resize, LISTS, { texts: [125, 150, 100], sizes });

    // The headers are out of sight in two lines, and still there to name each cell.
    await resize(720, 700);
    for (const [name, path, opened] of LISTS) {
      await page.goto(`${origin}/#${path}`);
      await page.reload();
      await opened(page);
      const tables = await page.locator(".mc-list-table").evaluateAll((found) =>
        found.map((table) => ({
          twoLines: getComputedStyle(table).display === "block",
          header: table.querySelector("thead").offsetHeight,
        })),
      );
      for (const shown of tables) {
        assert.deepEqual(shown, { twoLines: true, header: 1 }, `${name} is not in two lines`);
      }
      const lists = await accessibleLists(page);
      assert.equal(lists.length, tables.length, `${name}: ${lists.length} for a screen reader`);
      for (const [head, ...rows] of lists) {
        assert(
          head?.length > 1 && head.every(([role]) => role === "columnheader"),
          `${name}: ${head}`,
        );
        assert(rows.length > 0, `${name} has no rows for a screen reader`);
        for (const row of rows) {
          assert.deepEqual(
            row.map(([role]) => role),
            head.map(() => "cell"),
            `${name}: ${row}`,
          );
        }
      }
    }
  } finally {
    await browser?.close();
    await stop();
    packs.remove();
  }
});

/**
 * The points of a row that open nothing, or what they should not: the whole row is its link (C3), but
 * for its fold and the cell with a link of its own (C4), which is that link from edge to edge.
 */
function deadSpots(row) {
  row.scrollIntoView({ block: "center" });
  const box = row.getBoundingClientRect();
  const link = row.querySelector(".mc-row-link");
  const cell = row.querySelector(".mc-row-second")?.getBoundingClientRect();
  const inCell = (x, y) =>
    cell && x > cell.left + 1 && x < cell.right - 1 && y > cell.top + 1 && y < cell.bottom - 1;
  const second = row.querySelector(".mc-row-second > a");
  const dead = [];
  for (let x = box.left + 2; x < box.right - 1; x += 6) {
    for (const y of [box.top + 3, box.top + box.height / 2, box.bottom - 3]) {
      const hit = document.elementFromPoint(x, y);
      const fold = hit?.closest("button");
      const other = second?.contains(hit);
      if (hit !== link && !other && !(fold && row.contains(fold))) {
        dead.push(`${x}, ${y}: ${hit?.className}`);
      }
      if (inCell(x, y) && !other) dead.push(`${x}, ${y}: under the second link`);
    }
  }
  const fold = row.querySelector("button")?.getBoundingClientRect();
  if (fold) {
    const at = document.elementFromPoint(fold.left + fold.width / 2, fold.top + fold.height / 2);
    if (!at?.closest("button")) dead.push("its fold is under the link");
  }
  if (cell) {
    const at = document.elementFromPoint(cell.left + cell.width / 2, cell.top + cell.height / 2);
    if (!second.contains(at)) dead.push("its second link is under the first");
    if (cell.width < 24 || cell.height < 20) dead.push("its second link is too small to press");
  }
  if (row.querySelector(".mc-button")) dead.push("a button");
  return dead;
}

/** Tab goes from a row's link to its second one, and a click on its cell or Enter follows it (C4). */
async function followsSecond(page, row, open, name) {
  const [first, second] = [row.locator(".mc-row-link"), row.locator(".mc-row-second > a")];
  assert.equal(await row.locator("a, button, [tabindex]").count(), 2, `${name}: its tab stops`);
  const [one, other] = [
    await first.getAttribute("aria-label"),
    await second.getAttribute("aria-label"),
  ];
  assert.match(other, /^Quiz: .+, (not taken|best \d+ of \d+)$/, name);
  assert.notEqual(one, other, name);
  const to = await second.getAttribute("href");
  assert.notEqual(to, await first.getAttribute("href"), name);
  await second.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await row.locator(".mc-row-second").boundingBox();
  await page.mouse.click(x + width - 3, y + height / 2);
  await page.waitForURL((url) => url.hash === to);
  await open();
  await first.focus();
  await page.keyboard.press("Tab");
  assert(await second.evaluate((el) => el === document.activeElement), `${name}: Tab went past it`);
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.hash === to);
  await open();
}

await step("A click anywhere on a row opens it, and its link is its one tab stop", async () => {
  const packs = withSystemDesign();
  const { address, stop } = await serve({ MORECODE_PACKS: packs.dir });
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const named = await browser.newPage();
    const renamed = await browser.newPage();
    for (const page of [named, renamed]) {
      await page.goto(address);
      await subjectRow(page, "System design").waitFor();
    }
    await withLongNames(renamed);
    const { origin } = new URL(address);
    const practice = (page) =>
      page
        .getByRole("link", { name: /^Quiz: / })
        .last()
        .waitFor();
    const places = [
      ...LISTS.filter(([, path]) => path !== "/problems"),
      ["a lesson's practice", "/sd/learn/foundations/interview-guide", practice],
      [
        "the problems of a lesson",
        "/learn/sliding-window/window-with-a-deque",
        (page) => page.locator(".mc-link-row").first().waitFor(),
      ],
    ];
    for (const [name, path, opened] of places) {
      // A lesson finds its quizzes by its topic's own name.
      const page = path.includes("/learn/") ? named : renamed;
      for (const width of [1280, 720]) {
        await page.setViewportSize({ width, height: 700 });
        const open = async () => {
          await page.goto(`${origin}/#${path}`);
          await page.reload();
          await opened(page);
        };
        await open();
        const rows = page.locator(".mc-link-row");
        const count = await rows.count();
        assert(count > 0, `${name} has no rows that are links`);
        for (let at = 0; at < Math.min(count, 14); at += 1) {
          assert.deepEqual(
            await rows.nth(at).evaluate(deadSpots),
            [],
            `${name}, ${width} px, ${at}`,
          );
        }
        const stops = await rows
          .first()
          .evaluate((row) =>
            [...row.querySelectorAll("a, button, [tabindex]")].map((one) => one.localName),
          );
        assert.equal(stops.filter((one) => one === "a").length, 1, `${name}: ${stops}`);
        assert(stops.length <= 2, `${name}: ${stops}`);
        // A cell with a link of its own is one more, with a name that tells it apart.
        const second = page.locator(".mc-link-row:has(.mc-row-second)").first();
        if (path === "/cards") assert.equal(await second.count(), 1, `${name} has no Quiz link`);
        if (await second.count()) await followsSecond(page, second, open, name);

        // The pointer on the chevron, at the far end from the name, and Enter on the name.
        const link = rows.first().locator(".mc-row-link");
        const to = await link.getAttribute("href");
        await rows.first().scrollIntoViewIfNeeded();
        const { x, y, width: wide, height } = await rows.first().boundingBox();
        await page.mouse.click(x + wide - 12, y + height / 2);
        await page.waitForURL((url) => url.hash === to);
        await open();
        await link.focus();
        await page.keyboard.press("Enter");
        await page.waitForURL((url) => url.hash === to);
      }
    }
  } finally {
    await browser?.close();
    await stop();
    packs.remove();
  }
});

await step("Cards & quizzes opened at a topic has it open and in view, once a visit", async () => {
  const packs = withSystemDesign();
  const { address, stop } = await serve({ MORECODE_PACKS: packs.dir });
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    // Too short a window for the topic's rows: its own is at the top of them.
    const page = await browser.newPage({ viewport: { width: 1280, height: 460 } });
    await page.goto(address);
    await subjectRow(page, "System design").waitFor();
    await page.goto(`${new URL(address).origin}/#/cards?topic=foundations`);
    const fold = page.getByRole("button", { name: "Hide the parts of Foundations" });
    await fold.waitFor();
    const top = () =>
      page
        .getByRole("link", { name: /^Foundations, flashcards/ })
        .evaluate((link) => Math.round(link.closest("tr").getBoundingClientRect().top));
    assert.equal(await top(), 12, "the topic's row is not at the top of a short window");
    await fold.click();
    // Folded by hand, it is folded on the next visit without the topic.
    await page.getByRole("button", { name: "Show the parts of Foundations" }).waitFor();
    await page.evaluate(() => {
      location.hash = "#/sd/learn";
    });
    await page.locator(".mc-learn-row").first().waitFor();
    await page.evaluate(() => {
      location.hash = "#/cards";
    });
    await page.getByRole("button", { name: "Show the parts of Foundations" }).waitFor();
    assert((await top()) > 100, "the page does not start at its top");
  } finally {
    await browser?.close();
    await stop();
    packs.remove();
  }
});

/** Where the shown tooltip is wrong: out of the window or its list, or under something. */
function tipFaults(tip) {
  const box = tip.getBoundingClientRect();
  const list = tip.closest(".mc-list").getBoundingClientRect();
  const found = [];
  if (box.bottom > innerHeight || box.left < list.left - 1 || box.right > list.right + 1) {
    found.push(
      `it is at ${box.left} to ${box.right}, down to ${box.bottom}, in ${list.left}, ${list.right}`,
    );
  }
  // It lets the pointer through, but for this look at what is over it.
  tip.style.pointerEvents = "auto";
  for (const x of [box.left + 8, box.left + box.width / 2, box.right - 8]) {
    const over = document.elementFromPoint(x, box.top + box.height / 2);
    if (over !== tip) found.push(`${over?.className} is over it`);
  }
  tip.style.pointerEvents = "";
  return found;
}

await step(
  "A due problem's step says when it comes back, by the pointer and the keyboard",
  async () => {
    const packs = withSystemDesign();
    const { address, stop } = await serve({ MORECODE_PACKS: packs.dir });
    let browser = null;
    try {
      browser = await chromium.launch({
        ...(executablePath ? { executablePath } : { channel: "chrome" }),
      });
      const page = await browser.newPage();
      await page.goto(address);
      await subjectRow(page, "System design").waitFor();
      await withLongNames(page);
      const { origin } = new URL(address);
      const tip = page.getByRole("tooltip");
      for (const width of [1280, 720, 480]) {
        await page.setViewportSize({ width, height: 700 });
        await page.goto(`${origin}/#/review`);
        await page.reload();
        await groups(page);
        const rows = page.locator(".mc-link-row", { has: page.locator(".mc-step") });
        assert.equal(await rows.count(), 5);
        const to = await rows.nth(1).locator(".mc-row-link").getAttribute("href");
        for (const at of [0, 1, 4]) {
          await rows.nth(at).evaluate((row) => row.scrollIntoView({ block: "center" }));
          const {
            x,
            y,
            width: wide,
            height,
          } = await rows.nth(at).locator(".mc-step").boundingBox();
          await page.mouse.move(x + wide / 2, y + height / 2);
          await tip.waitFor();
          assert.equal(await tip.textContent(), "Pass and it comes back in 30 days");
          assert.deepEqual(await tip.evaluate(tipFaults), [], `${width} px, row ${at}`);
          await page.mouse.move(2, 2);
          await tip.waitFor({ state: "hidden" });
        }
        // By the keyboard: Tab from one row's link to the next, and Escape.
        await rows.first().locator(".mc-row-link").focus();
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute("href")), to);
        await tip.waitFor();
        assert.deepEqual(await tip.evaluate(tipFaults), [], `${width} px, by the keyboard`);
        await page.keyboard.press("Escape");
        await tip.waitFor({ state: "hidden" });
        // The step is not a dead spot: a click on it opens the row.
        await rows.nth(1).locator(".mc-step").scrollIntoViewIfNeeded();
        const { x, y } = await rows.nth(1).locator(".mc-step").boundingBox();
        await page.mouse.click(x + 4, y + 6);
        await page.waitForURL((url) => url.hash === to);
      }
    } finally {
      await browser?.close();
      await stop();
      packs.remove();
    }
  },
);

/** The row at the top of the problem list's view, how far it is scrolled, and what is wrong. */
function topRow() {
  const view = document.querySelector(".mc-table-view");
  const box = view.getBoundingClientRect();
  const head = view.querySelector("thead").offsetHeight;
  const top = box.top + (head > 1 ? head : 0);
  const rows = [...view.querySelectorAll(".mc-row")]
    .map((row) => ({ at: Number(row.dataset.position), box: row.getBoundingClientRect() }))
    .filter((row) => row.box.bottom > top + 0.5 && row.box.top < box.bottom - 0.5);
  const found = [];
  if (!rows.length || rows[0].box.top > top + 1) found.push("a gap at the top");
  if (!rows.length || rows.at(-1).box.bottom < box.bottom - 1) found.push("a gap at the bottom");
  rows.slice(1).forEach((row, i) => {
    if (Math.abs(row.box.top - rows[i].box.bottom) > 1) found.push(`a gap at row ${row.at}`);
  });
  const focused = document.activeElement.closest(".mc-row")?.getBoundingClientRect();
  return {
    at: rows[0]?.at,
    offset: Math.round((rows[0]?.box.top ?? 0) - top),
    found,
    focusInView: focused && focused.top >= top - 1 && focused.bottom <= box.bottom + 1,
  };
}

await step("The problem list keeps its place, with rows as high as their names", async () => {
  const { address, stop } = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const page = await browser.newPage({ viewport: { width: 720, height: 700 } });
    await page.goto(address);
    await page.getByRole("heading", { name: "Due for review" }).waitFor();
    await withLongNames(page);
    await page.goto(`${new URL(address).origin}/#/problems`);
    await page.locator(".mc-row").first().waitFor();
    const settled = async (what) => {
      await page.waitForTimeout(150);
      const row = await page.evaluate(topRow);
      assert.deepEqual(row.found, [], what);
      return row;
    };
    await page.mouse.move(400, 500);
    let last = -1;
    for (let turn = 0; turn < 8; turn += 1) {
      await page.mouse.wheel(0, 500);
      const { at } = await settled("scrolling down");
      assert(at > last, `row ${at} is at the top after row ${last}`);
      last = at;
    }
    // From the end, over rows that were never drawn.
    await page.evaluate(() => {
      const view = document.querySelector(".mc-table-view");
      view.scrollTop = view.scrollHeight;
    });
    last = (await settled("at the end")).at;
    for (let turn = 0; turn < 5; turn += 1) {
      await page.mouse.wheel(0, -500);
      const { at } = await settled("scrolling up");
      assert(at < last, `row ${at} is at the top after row ${last}`);
      last = at;
    }
    const left = await settled("before a resize");
    await page.setViewportSize({ width: 1280, height: 700 });
    assert.equal((await settled("in columns")).at, left.at, "the row at the top, in columns");
    await page.setViewportSize({ width: 720, height: 700 });
    assert.equal((await settled("in two lines again")).at, left.at, "the row at the top, again");

    const before = await settled("before leaving");
    await page.evaluate(() => {
      location.hash = "#/learn";
    });
    await page.locator(".mc-learn-row").first().waitFor();
    await page.goBack();
    await page.locator(".mc-row").first().waitFor();
    assert.deepEqual(
      await settled("back on the list"),
      before,
      "the list is not where it was left",
    );

    await page.getByRole("searchbox", { name: "Search problems" }).focus();
    for (let row = 0; row < 25; row += 1) {
      await page.keyboard.press("ArrowDown");
      assert((await page.evaluate(topRow)).focusInView, `row ${row} has the focus out of view`);
    }
  } finally {
    await browser?.close();
    await stop();
  }
});

await step(
  "Every page starts at the same height, and Problems' filters fit on one row",
  async () => {
    const packs = withSystemDesign();
    const { address, stop } = await serve({ MORECODE_PACKS: packs.dir });
    let browser = null;
    try {
      browser = await chromium.launch({
        ...(executablePath ? { executablePath } : { channel: "chrome" }),
      });
      // The narrowest window with the filters on one row, the sidebar open (C8).
      const page = await browser.newPage({ viewport: { width: 1000, height: 560 } });
      const { origin } = new URL(address);
      await page.goto(address);
      for (const path of [
        "/today",
        "/review",
        "/problems",
        "/learn",
        "/sd/learn",
        "/cards",
        "/settings",
      ]) {
        await page.goto(`${origin}/#${path}`);
        const inner = page.locator(".mc-page-inner");
        await inner.locator("h1").waitFor();
        const top = await inner.evaluate(
          (box) => box.firstElementChild.getBoundingClientRect().top,
        );
        assert.equal(top, 28, `${path} starts at ${top} px`);
      }
      for (const query of ["", "?set=blind-75&topic=Arrays+%26+Hashing&difficulty=medium"]) {
        await page.goto(`${origin}/#/problems${query}`);
        await page.locator(".mc-row").first().waitFor();
        const row = await page.locator(".mc-filters").evaluate((bar) => ({
          tops: [...bar.children].map((one) => Math.round(one.getBoundingClientRect().top)),
          search: bar.querySelector(".mc-search").getBoundingClientRect().width,
        }));
        assert.equal(row.tops.length, 6);
        assert.equal(new Set(row.tops).size, 1, `the filters' tops: ${row.tops}`);
        assert(row.search >= 150, `the search is ${row.search} px wide`);
      }
    } finally {
      await browser?.close();
      await stop();
      packs.remove();
    }
  },
);

await step("The jump box opens from Ctrl K and Search, in the editor too", async () => {
  const { address, stop } = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const { origin } = new URL(address);
    await page.goto(address);
    await page.getByRole("heading", { name: "Due for review" }).waitFor();
    await page.goto(`${origin}/#/problems`);
    await page.locator(".mc-row").first().waitFor();
    const dialog = page.getByRole("dialog", { name: "Search", exact: true });
    const box = dialog.getByRole("combobox", { name: "Search", exact: true });
    const button = page.getByRole("button", { name: "Search", exact: true });

    // From the sidebar button, at the width where it has its name.
    await button.click();
    await dialog.waitFor();
    await box.waitFor();
    assert(await box.evaluate((el) => el === document.activeElement), "the combobox has no focus");
    await box.fill("sum");
    await dialog.getByRole("option").first().waitFor();
    const aria = await page.evaluate(() => {
      const input = document.querySelector('[role="combobox"]');
      const list = document.getElementById(input.getAttribute("aria-controls") ?? "");
      const active = document.getElementById(input.getAttribute("aria-activedescendant") ?? "");
      return {
        expanded: input.getAttribute("aria-expanded"),
        listRole: list?.getAttribute("role"),
        activeRole: active?.getAttribute("role"),
        selected: active?.getAttribute("aria-selected"),
        listbox: document.querySelectorAll('[role="listbox"]').length,
      };
    });
    assert.equal(aria.expanded, "true");
    assert.equal(aria.listbox, 1);
    assert.equal(aria.listRole, "listbox");
    assert.equal(aria.activeRole, "option");
    assert.equal(aria.selected, "true");
    // Lessons and their parts first (a word of read time or whose part it is, no pills), then at
    // most eight problems, each with its Difficulty pill.
    const rows = await dialog.getByRole("option").evaluateAll((options) =>
      options.map((option) => ({
        text: option.textContent ?? "",
        lesson: option.querySelector(".mc-jump-aside")?.textContent ?? null,
      })),
    );
    const lessons = rows.filter((row) => row.lesson !== null);
    const problems = rows.filter((row) => row.lesson === null);
    assert(problems.length > 0 && problems.length <= 8, `${problems.length} problems shown`);
    assert(lessons.length > 0 && lessons.length <= 5, `${lessons.length} lessons shown`);
    assert.deepEqual(rows, [...lessons, ...problems], "a lesson comes after a problem");
    assert(
      lessons.every((row) => /^Lesson|· part$/.test(row.lesson)),
      "a lesson's row says neither its read time nor whose part it is",
    );
    assert(
      problems.every((row) => /Easy|Medium|Hard/.test(row.text)),
      "a row has no Difficulty pill",
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert(
      await button.evaluate((el) => el === document.activeElement),
      "Escape did not give the focus back",
    );

    // At 800 px it is the rail: the icon alone still opens it, and Enter opens the first match.
    await page.setViewportSize({ width: 800, height: 600 });
    await page.waitForFunction(
      () => document.querySelector(".mc-sidebar").getBoundingClientRect().width === 56,
    );
    await button.click();
    await dialog.waitFor();
    await box.waitFor();
    await box.fill("Two Sum");
    await page.keyboard.press("Enter");
    await page.locator(".mc-ws-title").waitFor();
    assert.equal(
      await page.evaluate(() => location.hash),
      "#/problems/two-sum",
      "Enter did not open Two Sum",
    );

    // Ctrl K in the CodeMirror editor opens it, leaves the code, and Escape returns to the editor.
    await page.locator(".cm-content").click();
    const before = await page.evaluate(() => document.querySelector(".cm-content").textContent);
    await page.keyboard.press("Control+k");
    await dialog.waitFor();
    await box.waitFor();
    assert(
      await box.evaluate((el) => el === document.activeElement),
      "Ctrl K left the focus behind",
    );
    assert.equal(
      await page.evaluate(() => document.querySelector(".cm-content").textContent),
      before,
      "Ctrl K changed the code",
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert(
      await page.evaluate(() => Boolean(document.activeElement.closest(".cm-editor"))),
      "focus did not return to the editor",
    );

    // A press outside closes it too.
    await page.keyboard.press("Control+k");
    await dialog.waitFor();
    await page.mouse.click(4, 4);
    await dialog.waitFor({ state: "detached" });
  } finally {
    await browser?.close();
    await stop();
  }
});

/** A bridge whose update failed, with a long message, a release page and a nightly's many notes. */
function failedBridge() {
  window.morecodeDesktop = {
    version: 4,
    appVersion: "0.0.0",
    data: { saveBackup: async () => ({ ok: false, reason: "cancelled" }) },
    updates: {
      state: async () => ({
        kind: "error",
        version: "99.0.0",
        notes: Array.from({ length: 60 }, (_, at) => `- feat(ui): change number ${at}`).join("\n"),
        publishedAt: "2026-12-19T03:43:00Z",
        size: 91000000,
        page: "https://example.invalid/releases/tag/v99.0.0",
        stage: "download",
        message: "The download stopped before it ended, as the network went away",
        releasePage: "https://example.invalid/releases",
      }),
      onState: () => () => {},
      settings: async () => ({ enabled: true, channel: "stable", forcedOff: false }),
      retry: async () => {},
    },
  };
}

await step(
  "The update button's popover is whole, over everything, and closes after a click",
  async () => {
    const { address, stop } = await serve();
    let browser = null;
    try {
      browser = await chromium.launch({
        ...(executablePath ? { executablePath } : { channel: "chrome" }),
      });
      const page = await browser.newPage();
      await page.addInitScript(failedBridge);
      // The server's address first, for its token, as every step here does.
      await page.goto(address);
      await page.getByRole("heading", { name: "Due for review" }).waitFor();
      const { origin } = new URL(address);
      const popover = page.locator(".mc-update-notes");
      for (const [width, height, path] of [
        [1280, 800, "/today"],
        [1280, 460, "/today"],
        [800, 460, "/today"],
        [1280, 600, "/problems/two-sum"],
        [800, 600, "/problems/two-sum"],
      ]) {
        const where = `${path} at ${width} by ${height}`;
        await page.setViewportSize({ width, height });
        await page.goto(`${origin}/#${path}`);
        const button = page.getByRole("button", { name: /^MoreCode 99\.0\.0 did not download/ });
        await page.mouse.move(width / 2, height / 2);
        await button.hover();
        await popover.waitFor();
        const seen = await page.evaluate(() => {
          const box = document.querySelector(".mc-update-notes").getBoundingClientRect();
          const button = document.querySelector(".mc-update-button").getBoundingClientRect();
          const inset = 6;
          const corners = [
            [box.left + inset, box.top + inset],
            [box.right - inset, box.top + inset],
            [box.left + inset, box.bottom - inset],
            [box.right - inset, box.bottom - inset],
          ];
          const body = document.querySelector(".mc-update-notes-body");
          const link = document.querySelector(".mc-update-notes-page").getBoundingClientRect();
          return {
            inWindow:
              box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
            // What is drawn at each corner is the popover's own: nothing lies over it.
            covered: corners.filter(
              ([x, y]) => !document.elementFromPoint(x, y)?.closest(".mc-update-notes"),
            ).length,
            overButton:
              box.left < button.right &&
              box.right > button.left &&
              box.top < button.bottom &&
              box.bottom > button.top,
            scrolls: body.clientHeight > 20 && body.scrollHeight > body.clientHeight,
            linkInside: link.bottom <= box.bottom && link.width > 0,
          };
        });
        assert.deepEqual(
          seen,
          { inWindow: true, covered: 0, overButton: false, scrolls: true, linkInside: true },
          where,
        );
        // A click leaves the focus behind: the popover goes with the pointer all the same.
        await button.click();
        await page.mouse.move(width / 2, 2);
        await popover.waitFor({ state: "detached" });
      }
    } finally {
      await browser?.close();
      await stop();
    }
  },
);

/** The subjects the sidebar has to have room for (C9), after the ones the packs teach. */
const MORE_SUBJECTS = [
  ["operating-systems", "Operating systems and computer networks"],
  ["behavioural", "Behavioural"],
];

await step("The sidebar has room for six subjects, in the smallest window", async () => {
  const packs = withSystemDesign();
  const { address, stop } = await serve({ MORECODE_PACKS: packs.dir });
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    // The update's button takes no room from them, whatever the text's size.
    for (const [update, shell, texts, sizes] of [
      [
        "no update",
        bridge,
        TEXT,
        [
          [1280, 460],
          [800, 460],
          [900, 640],
          [900, 641],
          [901, 641],
          [1280, 800],
        ],
      ],
      [
        "an update that failed",
        failedBridge,
        TEXT,
        [
          [1280, 460],
          [800, 460],
          [1280, 641],
        ],
      ],
    ]) {
      const page = await browser.newPage();
      await page.addInitScript(shell);
      await page.route(
        (url) => url.pathname === "/api/subjects",
        async (route) => {
          const response = await route.fetch();
          const subjects = await response.json();
          const more = MORE_SUBJECTS.map(([id, name]) => ({ ...subjects[1], id, name }));
          await route.fulfill({ response, json: [...subjects, ...more] });
        },
      );
      await page.goto(address);
      await subjectRow(page, "Behavioural").waitFor();
      assert.equal(await page.locator(".mc-side-subjects a").count(), 6);
      const settled = (path) => async () => {
        await subjectRow(page, "Behavioural").waitFor();
        assert.equal(await page.locator(".mc-sidebar [aria-current]").count(), 1, path);
      };
      await walk(
        page,
        new URL(address).origin,
        (width, height) => page.setViewportSize({ width, height }),
        ["/today", "/learn", "/cards"].map((path) => [
          `six subjects, ${update}, on ${path}`,
          path,
          settled(path),
        ]),
        { texts, sizes },
      );
      await page.close();
    }
  } finally {
    await browser?.close();
    await stop();
    packs.remove();
  }
});

await step("A subject's tabs keep the title, the focus and the way back", async () => {
  const packs = withSystemDesign();
  const { address, stop } = await serve({ MORECODE_PACKS: packs.dir });
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 600 } });
    await page.goto(address);
    const hash = () => page.evaluate(() => location.hash);
    const titleTop = () =>
      page
        .locator("h1")
        .evaluate((title) => [title.textContent, title.getBoundingClientRect().top]);
    for (const [subject, first, second, shown] of [
      ["Algorithms", "#/learn", "#/problems", ".mc-row"],
      ["System design", "#/sd/learn", "#/cards", ".mc-list-table"],
    ]) {
      await subjectRow(page, subject).click();
      await page.locator(".mc-learn-row").first().waitFor();
      assert.equal(await hash(), first, `${subject} opens at Learn the first time`);
      const title = await titleTop();
      // By the keyboard: into the tabs, to the other one, which keeps the focus.
      await openTab(page, "Learn").focus();
      await page.keyboard.press("ArrowRight");
      await page.locator(shown).first().waitFor();
      assert.equal(await hash(), second);
      assert.deepEqual(await titleTop(), title, "the title moved with the tab");
      assert.equal(
        await page.evaluate(() => document.activeElement.getAttribute("aria-selected")),
        "true",
        "the tab that opened has no focus",
      );
      await page.goBack();
      await page.locator(".mc-learn-row").first().waitFor();
      assert.equal(await hash(), first);
      // Learn scrolled to its end leaves the other tab at its top.
      await page.locator(".mc-subject").evaluate((box) => {
        box.scrollTop = box.scrollHeight;
      });
      await page.getByRole("tab", { name: /^(Problems|Cards)/ }).evaluate((tab) => tab.click());
      await page.locator(shown).first().waitFor();
      assert.deepEqual(await titleTop(), title, "the other tab does not start at its top");
      // From elsewhere the row opens the tab that was left.
      await page.getByRole("link", { name: "Today", exact: true }).click();
      await page.getByRole("heading", { name: "Due for review" }).waitFor();
      await subjectRow(page, subject).click();
      await page.locator(shown).first().waitFor();
      assert.equal(await hash(), second);
    }
  } finally {
    await browser?.close();
    await stop();
    packs.remove();
  }
});

/** Where a problem is: what must be the same after a visit elsewhere. */
const place = (page) =>
  page.evaluate(() => ({
    address: location.hash,
    code: Math.round(document.querySelector(".cm-scroller").scrollTop),
    cursor: document.querySelector(".mc-ws-status span:nth-child(2)").textContent,
    tab: document.querySelector('.mc-ws-tabs [aria-selected="true"]').textContent,
    panel: Math.round(document.querySelector(".mc-ws-panel:not([hidden])").scrollTop),
  }));

// The editor is scrolled in the frames after it is drawn or resized, not at once.
const scrolledTo = (page, top) =>
  page.waitForFunction(
    (top) => Math.abs(document.querySelector(".cm-scroller").scrollTop - top) <= 1,
    top,
  );

await step("A problem that was left for another screen is as it was", async () => {
  const { address, stop } = await serve();
  let browser = null;
  try {
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    });
    const page = await browser.newPage({ viewport: { width: 1000, height: 560 } });
    const { origin } = new URL(address);
    await page.goto(address);
    await page.getByRole("heading", { name: "Due for review" }).waitFor();
    await page.goto(`${origin}/#/problems/3sum`);
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    const code = Array.from({ length: 120 }, (_, i) => `line_${i + 1} = ${i + 1}`).join("\n");
    await page.keyboard.insertText(code);
    await page.locator(".cm-scroller").evaluate((box) => {
      box.scrollTop = 900;
    });
    await page.locator(".cm-line", { hasText: /^line_60 = 60$/ }).click();
    await page.locator(".mc-ws-panel:not([hidden])").evaluate((box) => {
      box.scrollTop = 120;
    });
    const left = await place(page);
    assert(left.code > 0 && left.panel > 0, `nothing is scrolled: ${JSON.stringify(left)}`);

    // Another screen, and back by Today's Continue, which leads to the problem left half done.
    const tab = (name) =>
      page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).first();
    const back = async () => {
      await tab("Today").click();
      await page.getByRole("link", { name: /^Continue / }).click();
    };
    const away = async () => {
      // The brand in the problem's bar leads to Today, then the sidebar to its subject.
      await page.getByRole("banner").getByRole("link", { name: "MoreCode" }).click();
      await page.getByRole("heading", { name: "Due for review" }).waitFor();
      await tab("Algorithms").click();
      await page.getByRole("tablist", { name: "Algorithms" }).waitFor();
    };
    await away();
    await back();
    await page.locator(".cm-editor").waitFor();
    await scrolledTo(page, left.code);
    assert.deepEqual(await place(page), left, "back from its subject");

    // A draft that got shorter, as the command line can make it.
    await away();
    await page.evaluate(async () => {
      const saved = await fetch("/api/drafts/3sum", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: "x = 1\n" }),
      });
      if (!saved.ok) throw new Error(await saved.text());
    });
    const broken = [];
    page.on("pageerror", (error) => broken.push(error.message));
    await back();
    await page.getByText("Line 2, column 1", { exact: true }).waitFor();
    await page.locator(".cm-line", { hasText: /^x = 1$/ }).waitFor();
    assert.deepEqual(broken, []);
  } finally {
    await browser?.close();
    await stop();
  }
});

await step("The window never scrolls, in the desktop app", async () => {
  const home = mkdtempSync(join(tmpdir(), "morecode-e2e-layout-"));
  const windowed = ["x11", "xvfb"].includes(process.env.MORECODE_E2E_DISPLAY ?? "");
  let app = null;
  try {
    app = await _electron.launch({
      executablePath: createRequire(import.meta.url)("electron"),
      args: [
        resolve(import.meta.dirname, ".."),
        `--user-data-dir=${join(home, "profile")}`,
        windowed ? "--ozone-platform=x11" : "--ozone-platform=headless",
      ],
      env: { ...process.env, MORECODE_HOME: join(home, "data"), MORECODE_UPDATES: "off" },
    });
    const page = await app.firstWindow();
    await page.getByRole("heading", { name: "Due for review" }).waitFor();
    // A tiling window manager does not ask for the window's minimum size.
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setMinimumSize(1, 1),
    );
    await walk(page, "morecode://app", (width, height) =>
      app.evaluate(
        ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
        [width, height],
      ),
    );
  } finally {
    const closed = app?.waitForEvent("close");
    await app?.evaluate(({ app: shell }) => shell.quit()).catch(() => {});
    await closed;
    rmSync(home, { recursive: true, force: true, maxRetries: 10 });
  }
});

await step(
  "The window never scrolls, with System design installed too, in the desktop app",
  async () => {
    const home = mkdtempSync(join(tmpdir(), "morecode-e2e-layout-"));
    const packs = withSystemDesign();
    const windowed = ["x11", "xvfb"].includes(process.env.MORECODE_E2E_DISPLAY ?? "");
    let app = null;
    try {
      app = await _electron.launch({
        executablePath: createRequire(import.meta.url)("electron"),
        args: [
          resolve(import.meta.dirname, ".."),
          `--user-data-dir=${join(home, "profile")}`,
          windowed ? "--ozone-platform=x11" : "--ozone-platform=headless",
        ],
        env: {
          ...process.env,
          MORECODE_HOME: join(home, "data"),
          MORECODE_PACKS: packs.dir,
          MORECODE_UPDATES: "off",
        },
      });
      const page = await app.firstWindow();
      await subjectRow(page, "System design").waitFor();
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setMinimumSize(1, 1),
      );
      await walk(
        page,
        "morecode://app",
        (width, height) =>
          app.evaluate(
            ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
            [width, height],
          ),
        LESSON_SUBJECTS,
      );
    } finally {
      const closed = app?.waitForEvent("close");
      await app?.evaluate(({ app: shell }) => shell.quit()).catch(() => {});
      await closed;
      rmSync(home, { recursive: true, force: true, maxRetries: 10 });
      packs.remove();
    }
  },
);
console.log("\nThe layout passed.");
