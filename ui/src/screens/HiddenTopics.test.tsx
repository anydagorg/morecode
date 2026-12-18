import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, json, refuse } from "../api/mock";
import { routes } from "../routes";

type Mock = ReturnType<typeof createMockApi>;

const TWO = "Two Sum";
const LONGEST = "Longest Substring Without Repeating Characters";
const MERGE = "Merge k Sorted Lists";
const RIGHT = "class Solution:\n    def longestSubstring(self, s):\n        return len(s)\n";

/** What names the topic of a problem that is not solved: topics, sections of sets, wiki pages. */
const SECRETS = ["Sliding Window", "Linked List", "sliding-window", "two-pointers", "wiki:"];

/**
 * A mock whose topics are hidden. Two Sum alone is solved. The packs' order is neither by
 * difficulty nor by title, and a pack's set without sections holds every problem.
 */
function hidden() {
  const mock = createMockApi();
  mock.data.settings.blind = true;
  mock.data.problems.reverse();
  const slugs = mock.data.problems.map((problem) => problem.slug);
  mock.data.sets.push({
    id: "every",
    pack: "starter",
    title: "Friday",
    description: "",
    sections: [{ title: null, problems: slugs }],
  });
  return mock;
}

function show(path: string, mock: Mock) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const api = createApi({ baseUrl: "http://mock", fetch: mock.fetch });
  render(<App api={api} router={router} />);
  const go = (to: string) => act(async () => void router.navigate(to));
  return { mock, go, at: () => router.state.location.pathname };
}

async function openList(path = "/practice", mock = hidden()) {
  const shown = show(path, mock);
  await screen.findByRole("table");
  return shown;
}

const editor = () => {
  const element = document.querySelector<HTMLElement>(".cm-editor");
  const view = element && EditorView.findFromDOM(element);
  if (!view) throw new Error("There is no editor");
  return view;
};
/** The problem's page, read and with its editor. */
const problemPage = (title: string) =>
  waitFor(() => {
    screen.getByRole("heading", { level: 1, name: title });
    editor();
  });

async function openProblem(mock = hidden(), path = "/practice/longest-substring", title = LONGEST) {
  const shown = show(path, mock);
  await problemPage(title);
  return shown;
}

const click = (element: Element) => act(async () => fireEvent.click(element));
const altW = () =>
  act(async () => void fireEvent.keyDown(document.body, { key: "w", altKey: true, code: "KeyW" }));
const titles = () =>
  Array.from(document.querySelectorAll(".mc-row .mc-title"), (link) => link.textContent);
const topicsOf = (title: string) =>
  screen.getByRole("link", { name: title }).closest("tr")?.querySelector(".mc-topics");
const question = () => screen.getByRole("tabpanel", { name: "Question" });
const pills = () =>
  Array.from(question().querySelectorAll(".mc-pill"), (pill) => pill.textContent?.trim());
const reading = () => screen.queryByRole("navigation", { name: "Related reading" });
const wiki = () => screen.queryByRole("region", { name: "Wiki" });
const pickOne = () => screen.getByRole("button", { name: "Pick one" });

/** Everything drawn in `element`, its tooltips, its accessible names and its links included. */
function expectNoSecret(element: Element) {
  for (const secret of SECRETS) expect(element.outerHTML).not.toContain(secret);
}

test.each([
  ["all problems", "/practice"],
  ["a pack's set with sections", "/practice?set=blind-75"],
  ["a pack's set without sections", "/practice?set=every"],
  ["an address with a topic", "/practice?topic=Linked+List"],
])("%s: no row gives a topic away, and the easiest is first", async (_, path) => {
  await openList(path);
  expect(titles()).toEqual([TWO, LONGEST, MERGE]);
  expectNoSecret(document.body);
  expect(document.querySelector(".mc-section")).toBeNull();

  // A solved problem keeps its topic, and the others have neither a tooltip nor a name.
  expect(topicsOf(TWO)?.textContent).toBe("Arrays & Hashing");
  expect(topicsOf(TWO)?.getAttribute("title")).toBe("Arrays & Hashing");
  for (const title of [LONGEST, MERGE]) {
    expect(topicsOf(title)?.outerHTML).toBe('<td class="mc-topics"></td>');
  }

  expect(screen.queryByRole("combobox", { name: "Topic" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Move/ })).toBeNull();
  expect(screen.getByText("Topics are hidden.")).toBeTruthy();
  expect(screen.getByText("Easiest first")).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/blind(?! 75)/i);
  await click(screen.getByRole("link", { name: "Change in Settings" }));
  expect(await screen.findByRole("switch", { name: HIDE })).toBeTruthy();
});

test("with the setting off, a list says nothing of it and keeps its own order", async () => {
  const mock = hidden();
  mock.data.settings.blind = false;
  await openList("/practice?set=every", mock);
  expect(titles()).toEqual([MERGE, LONGEST, TWO]);
  expect(topicsOf(MERGE)?.textContent).toBe("Linked List");
  expect(screen.getByRole("combobox", { name: "Topic" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Move/ })).toBeNull();
  expect(screen.queryByText("Topics are hidden.")).toBeNull();
  expect(screen.queryByText("Easiest first")).toBeNull();
});

test("a list whose settings cannot be read still hides what the server says to hide", async () => {
  const mock = hidden();
  mock.on("GET /api/settings", () => refuse(500, "broken", "no"));
  await openList("/practice?set=blind-75", mock);
  expect(titles()).toEqual([TWO, LONGEST, MERGE]);
  expectNoSecret(document.body);
});

test("a problem says that its topic is hidden, with no page about it, not even by Alt+W", async () => {
  await openProblem();
  expect(pills()).toEqual(["Medium", "Topic hiddenShow"]);
  expect(reading()).toBeNull();
  // The mock's statement links to a wiki page.
  expect(question().textContent).toContain("[topic hidden]");
  expectNoSecret(question());
  expect(document.title).not.toContain("Sliding");
  await altW();
  expect(wiki()).toBeNull();
});

test("the pill does not say how many topics there are", async () => {
  const mock = hidden();
  for (const problem of mock.data.problems) problem.topics = ["Tries", "Trees", "Graphs", "Stack"];
  await openProblem(mock);
  expect(pills()).toEqual(["Medium", "Topic hiddenShow"]);
});

test("Show brings the topics, the reading and Alt+W back for this visit, and no longer", async () => {
  const { mock, go } = await openProblem();
  await click(screen.getByRole("button", { name: "Show the topic" }));
  expect(pills()).toEqual(["Medium", "Sliding Window"]);
  expect(document.activeElement?.className).toBe("mc-ws-pills");
  expect(
    within(reading() as HTMLElement).getByRole("link", { name: "Sliding window" }),
  ).toBeTruthy();
  expect(question().textContent).not.toContain("[topic hidden]");
  await altW();
  expect(wiki()).toBeTruthy();
  expect(mock.data.settings.blind).toBe(true);
  expect(mock.requests).not.toContain("PATCH /api/settings");

  await go("/practice");
  await screen.findByRole("table");
  expectNoSecret(document.body);
  await go("/practice/longest-substring");
  await problemPage(LONGEST);
  expect(pills()).toEqual(["Medium", "Topic hiddenShow"]);
  // The page read in the visit before is not opened again either.
  await altW();
  expect(wiki()).toBeNull();
});

test("an accepted Submit shows the topics at once, on the page and in the list", async () => {
  const { mock, go } = await openProblem();
  const submit = async (code: string) => {
    await act(async () =>
      editor().dispatch({ changes: { from: 0, to: editor().state.doc.length, insert: code } }),
    );
    await click(screen.getByRole("button", { name: "Submit" }));
  };
  const answered = (text: string) =>
    waitFor(() =>
      expect(screen.getByRole("region", { name: "Console" }).textContent).toContain(text),
    );

  await submit(RIGHT.replace("len(s)", "3"));
  await answered("Wrong answer");
  expect(pills()).toEqual(["Medium", "Topic hiddenShow"]);

  const reads = () => mock.requests.filter((one) => one === "GET /api/problems/longest-substring");
  const before = reads().length;
  await submit(RIGHT);
  await answered("Accepted");
  expect(pills()).toEqual(["Medium", "Sliding Window"]);
  expect(reading()).toBeTruthy();
  expect(reads()).toHaveLength(before);

  await go("/practice");
  await screen.findByRole("table");
  expect(topicsOf(LONGEST)?.textContent).toBe("Sliding Window");
  expect(topicsOf(MERGE)?.textContent).toBe("");
});

test.each([
  ["a pack's set with sections", "blind-75", "Blind 75"],
  ["a pack's set without sections", "every", "Friday"],
  ["all problems", "", "All problems"],
])(
  "%s: the arrows, the count and Next go easiest first, and solving moves none",
  async (_, set, name) => {
    const mock = hidden();
    for (const problem of mock.data.problems) problem.status = "todo";
    const shown = await openProblem(mock, `/practice/two-sum?set=${set}`, TWO);
    const row = async () => (await screen.findByText(/^\d+ of \d+$/)).parentElement?.parentElement;
    const arrows = () =>
      screen
        .getAllByRole("button", { name: /^(Previous|Next): .*\(Alt/ })
        .map((one) => one.getAttribute("title")?.replace(/ \(.*/, ""));
    const solve = async () => {
      const before = [(await row())?.textContent, arrows()];
      await act(async () =>
        editor().dispatch({ changes: { from: 0, to: editor().state.doc.length, insert: RIGHT } }),
      );
      await click(screen.getByRole("button", { name: "Submit" }));
      await screen.findByText(`${name} · ${solved} of 3 solved`);
      expect([(await row())?.textContent, arrows()]).toEqual(before);
    };
    const next = (title: string) => screen.queryByRole("button", { name: `Next: ${title}` });
    let solved = 1;

    expect((await row())?.textContent).toBe(`${name}1 of 3`);
    expect(arrows()).toEqual(["Previous: this is the first problem", `Next: ${LONGEST}`]);
    expectNoSecret((await row()) as Element);
    await solve();
    await click(next(LONGEST) as Element);
    await problemPage(LONGEST);
    expect((await row())?.textContent).toBe(`${name}2 of 3`);
    expect(arrows()).toEqual([`Previous: ${TWO}`, `Next: ${MERGE}`]);
    expectNoSecret((await row()) as Element);
    expectNoSecret(question());

    // The arrows go to a solved problem too, and Next goes round to the one that was left out.
    await act(
      async () => void fireEvent.keyDown(document.body, { key: "n", code: "KeyN", altKey: true }),
    );
    await problemPage(MERGE);
    expect((await row())?.textContent).toBe(`${name}3 of 3`);
    expect(arrows()).toEqual([`Previous: ${LONGEST}`, "Next: this is the last problem"]);
    solved = 2;
    await solve();
    expect(next(TWO)).toBeNull();
    await click(next(LONGEST) as Element);
    await problemPage(LONGEST);
    expect((await row())?.textContent).toBe(`${name}2 of 3`);
    solved = 3;
    await solve();
    expect(screen.queryByRole("button", { name: /^Next: (?!.*Alt)/ })).toBeNull();
    expect(shown.at()).toBe("/practice/longest-substring");
  },
);

test("the menu of problem sets names no topic", async () => {
  await openList("/practice?set=blind-75");
  await click(screen.getByRole("button", { name: "Problem set: Blind 75" }));
  expect(screen.getByRole("menuitemradio", { name: /^Blind 75/ })).toBeTruthy();
  expect(screen.getByRole("menuitemradio", { name: /^Friday/ })).toBeTruthy();
  expectNoSecret(document.body);
});

test("a Submit accepted after the user went back to the list shows the topic there", async () => {
  const mock = hidden();
  let accept = () => {};
  const accepted = new Promise<void>((done) => {
    accept = done;
  });
  mock.on("GET /api/runs/{id}/events", async () => {
    await accepted;
    const problem = mock.data.problems.find(({ slug }) => slug === "longest-substring");
    if (problem) problem.status = "solved";
    const finished = { event: "finished", verdict: "accepted", passed: 3, total: 3 };
    return new Response(`event: finished\ndata: ${JSON.stringify(finished)}\n\n`, {
      headers: { "content-type": "text/event-stream" },
    });
  });
  const { go } = await openProblem(mock);
  // The starter code: what is sent does not matter here, the stream above is the verdict.
  await click(screen.getByRole("button", { name: "Submit" }));
  await go("/practice?set=blind-75");
  await screen.findByRole("table");
  expect(topicsOf(LONGEST)?.textContent).toBe("");
  expect(screen.getByText("1 of 3 solved")).toBeTruthy();

  await act(async () => accept());
  await waitFor(() => expect(topicsOf(LONGEST)?.textContent).toBe("Sliding Window"));
  await screen.findByText("2 of 3 solved");
  expect(topicsOf(MERGE)?.textContent).toBe("");
});

test("the recent submissions on Progress name no topic, and its topics are still there", async () => {
  const mock = hidden();
  // A topic is ranked after three solved problems, more than these problems can give one.
  mock.on("GET /api/stats", () =>
    json({
      solved: 3,
      total: 8,
      by_difficulty: {
        easy: { solved: 3, total: 4 },
        medium: { solved: 0, total: 2 },
        hard: { solved: 0, total: 2 },
      },
      weeks: [{ start: "2026-12-14", new: 3, reviewed: 0 }],
      topics: [
        {
          name: "Sliding Window",
          total: 4,
          solved: 3,
          right_first_time: 2,
          usual_time_seconds: 240,
          ranked: true,
        },
      ],
    } satisfies Schemas["Stats"]),
  );
  const { go } = await openProblem(mock);
  await click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() =>
    expect(screen.getByRole("region", { name: "Console" }).textContent).toContain("Wrong answer"),
  );
  await go("/progress");
  const recent = await screen.findByRole("region", { name: "Recent submissions" });
  expect(await within(recent).findByRole("link", { name: new RegExp(LONGEST) })).toBeTruthy();
  expectNoSecret(recent);
  // They are about a topic and not about a problem, as on the Roadmap.
  const topics = screen.getByRole("table", { name: "Topics to work on" });
  expect(topics.textContent).toContain("Sliding Window");
});

test("the roadmap offers no list of a topic's problems, and hides nothing else", async () => {
  show("/practice?view=roadmap&topic=Sliding+Window", hidden());
  const panel = within(await screen.findByRole("complementary", { name: "Topic" }));
  expect(panel.getByRole("heading", { level: 2, name: "Sliding Window" })).toBeTruthy();
  expect(panel.getByRole("link", { name: new RegExp(LONGEST) })).toBeTruthy();
  expect(await panel.findByRole("list", { name: "Related reading" })).toBeTruthy();
  expect(panel.queryByRole("link", { name: "Show in the list" })).toBeNull();
});

const HIDE = "Hide topics until a problem is solved";
const theSwitch = () => screen.findByRole<HTMLInputElement>("switch", { name: HIDE });
/** The top bar's Settings, then "All settings" in its quick panel, then Practice in the menu. */
const openSettings = async () => {
  const button = screen.getByRole("button", { name: "Settings" });
  button.focus();
  await click(button);
  await click(screen.getByRole("button", { name: "All settings" }));
  const menu = await screen.findByRole("navigation", { name: "Settings sections" });
  await click(within(menu).getByRole("button", { name: /^Practice/ }));
};
const closeSettings = () => click(screen.getByRole("button", { name: "Close settings" }));

test("the switch saves at once, and the list opened right after follows it", async () => {
  const mock = createMockApi();
  const save: { done?: () => void } = {};
  const slow = new Promise<void>((done) => {
    save.done = done;
  });
  mock.on("PATCH /api/settings", async (request) => {
    const { blind } = await request.json();
    await slow;
    mock.data.settings.blind = blind;
    return json(mock.data.settings);
  });
  const { go } = show("/wiki", mock);
  await openSettings();
  const control = await theSwitch();
  expect(control.checked).toBe(false);
  expect(screen.getByRole("switch", { name: "Hide topics until a problem is solved" })).toBe(
    control,
  );
  expect(screen.getByRole("heading", { level: 2, name: "Practice" })).toBeTruthy();
  fireEvent.click(control);
  expect(control.checked).toBe(true);

  await closeSettings();
  await go("/practice");
  expect(screen.queryByRole("table")).toBeNull();
  await act(async () => save.done?.());
  await screen.findByRole("table");
  expect(topicsOf(LONGEST)?.textContent).toBe("");

  await openSettings();
  expect((await theSwitch()).checked).toBe(true);
});

test("the list behind Settings follows the switch, both ways", async () => {
  const mock = hidden();
  mock.data.settings.blind = false;
  await openList("/practice?set=blind-75", mock);
  const own = titles();
  expect(own).toEqual([TWO, MERGE, LONGEST]);
  await openSettings();
  await click(await theSwitch());
  await waitFor(() => expect(titles()).toEqual([TWO, LONGEST, MERGE]));
  expect(document.querySelector(".mc-section")).toBeNull();
  expectNoSecret(document.body);

  // The notice leads to the switch, and takes the focus back to the top bar when it has gone.
  await closeSettings();
  await click(screen.getByRole("link", { name: "Change in Settings" }));
  const control = await theSwitch();
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2, name: "Practice" }));
  await click(control);
  await waitFor(() => expect(titles()).toEqual(own));
  expect(topicsOf(MERGE)?.textContent).toBe("Linked List");
  expect(screen.queryByText("Topics are hidden.")).toBeNull();
  await closeSettings();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Settings" }));
});

test("the problem behind Settings follows the switch, and keeps the code and the tab", async () => {
  const mock = hidden();
  mock.data.settings.blind = false;
  const { go } = await openProblem(mock, "/practice/longest-substring?set=blind-75");
  await screen.findByText("3 of 3");
  const type = "# mine\n";
  await act(async () => editor().dispatch({ changes: { from: 0, insert: type } }));
  const before = editor();
  await altW();
  expect(wiki()).toBeTruthy();

  await openSettings();
  const control = await theSwitch();
  control.focus();
  await click(control);
  await waitFor(() => expect(pills()).toEqual(["Medium", "Topic hiddenShow"]));
  expect(reading()).toBeNull();
  // The page that was open beside it is about its topic, and closing it took no focus.
  expect(wiki()).toBeNull();
  expect(document.activeElement).toBe(control);
  await screen.findByText("2 of 3");
  expectNoSecret(question());
  expect(editor()).toBe(before);
  expect(editor().state.doc.toString()).toContain(type);

  // Show, then off and on again: that asks to hide them once more.
  await closeSettings();
  await click(screen.getByRole("button", { name: "Show the topic" }));
  expect(pills()).toEqual(["Medium", "Sliding Window"]);
  await openSettings();
  await click(await theSwitch());
  await screen.findByText("3 of 3");
  expect(pills()).toEqual(["Medium", "Sliding Window"]);
  await click(await theSwitch());
  await waitFor(() => expect(pills()).toEqual(["Medium", "Topic hiddenShow"]));
  await closeSettings();

  // A solved problem shows its topics whatever the switch says.
  await go("/practice/two-sum");
  await problemPage(TWO);
  await openSettings();
  await click(await theSwitch());
  await click(await theSwitch());
  expect(mock.data.settings.blind).toBe(true);
  expect(pills()).toEqual(["Easy", "Arrays & Hashing"]);
});

test("the roadmap behind Settings follows the switch", async () => {
  const mock = hidden();
  mock.data.settings.blind = false;
  show("/practice?view=roadmap&topic=Sliding+Window", mock);
  const link = () => screen.queryByRole("link", { name: "Show in the list" });
  await screen.findByRole("link", { name: "Show in the list" });
  await openSettings();
  await click(await theSwitch());
  await waitFor(() => expect(link()).toBeNull());
  await click(await theSwitch());
  await waitFor(() => expect(link()).toBeTruthy());
});

test("the switch goes back and says why when the server does not save it", async () => {
  const mock = createMockApi();
  mock.on("PATCH /api/settings", () => refuse(500, "broken", "The disk is full."));
  show("/settings", mock);
  const menu = await screen.findByRole("navigation", { name: "Settings sections" });
  fireEvent.click(within(menu).getByRole("button", { name: /^Practice/ }));
  const control = await theSwitch();
  fireEvent.click(control);
  expect(control.checked).toBe(true);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The server did not save that: The disk is full.",
  );
  expect(control.checked).toBe(false);
});

test("Pick one opens what the server picks from what the list shows", async () => {
  const mock = hidden();
  const asked: URLSearchParams[] = [];
  mock.on("GET /api/pick", (request) => {
    asked.push(new URL(request.url).searchParams);
    return json(mock.data.problems.find(({ slug }) => slug === "longest-substring"));
  });
  const { at } = await openList(
    "/practice?set=blind-75&text=s&difficulty=medium&difficulty=hard&topic=Trees&status=attempted&starred=true",
    mock,
  );
  expect(titles()).toEqual([LONGEST]);
  await click(pickOne());
  expect(String(asked[0])).toBe(
    "set=blind-75&text=s&status=attempted&starred=true&difficulty=medium&difficulty=hard",
  );
  await waitFor(() => expect(at()).toBe("/practice/longest-substring"));
});

test("Pick one reaches every unsolved problem shown, and is there with the setting off", async () => {
  for (const [at, slug] of ["merge-k-sorted-lists", "longest-substring"].entries()) {
    const mock = hidden();
    mock.data.settings.blind = false;
    mock.data.choose = (count) => {
      expect(count).toBe(2);
      return at;
    };
    const shown = await openList("/practice", mock);
    await click(pickOne());
    await waitFor(() => expect(shown.at()).toBe(`/practice/${slug}`));
    document.body.replaceChildren();
  }
});

test("Pick one is off when every problem shown is solved", async () => {
  const { mock, at } = await openList("/practice?status=solved");
  expect(titles()).toEqual([TWO]);
  expect(pickOne().getAttribute("aria-disabled")).toBe("true");
  expect(pickOne().title).toBe("Every problem shown is solved");
  await click(pickOne());
  expect(mock.requests).not.toContain("GET /api/pick");
  expect(at()).toBe("/practice");
});

test("Pick one says why when the server has nothing to pick", async () => {
  const mock = hidden();
  mock.on("GET /api/pick", () => refuse(404, "nothing_to_pick", "All are solved."));
  const { at } = await openList("/practice", mock);
  await click(pickOne());
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not pick a problem: All are solved.",
  );
  expect(at()).toBe("/practice");
});
