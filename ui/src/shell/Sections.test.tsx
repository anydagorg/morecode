import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { mockReview } from "../api/mockReviews";
import { routes } from "../routes";

/*
 * The sidebar's sections (S1), the fold, the label over a place's title (S4) and System design's
 * Learn and lessons (S3, S5): the same screens as Algorithms', fed the subject's path. The mock has
 * only Algorithms unless it is asked for both, as a release build has.
 */

type Mock = ReturnType<typeof createMockApi>;

const BOTH = ["algorithms", "system-design"] as const;

afterEach(() => localStorage.clear());

function open(path: string, mock: Mock = createMockApi({ subjects: BOTH })) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  return { mock, router };
}

const sidebar = () => within(screen.getByRole("navigation", { name: "Main" }));
const main = () => within(screen.getByRole("main"));
const label = (name: string) => sidebar().getByRole("button", { name: new RegExp(`^${name}`) });
const section = (name: string) => within(sidebar().getByRole("group", { name }));

/** The sidebar once the subjects and the settings have been read. */
const sectioned = () => sidebar().findByRole("group", { name: "System design" });

/** The names of the sidebar's items, top to bottom: links and the labels that fold. */
const order = () =>
  [...screen.getByRole("navigation", { name: "Main" }).querySelectorAll("a, button")]
    .filter((one) => !one.classList.contains("mc-brand") && !one.closest(".mc-side-foot button"))
    .map((one) => (one.getAttribute("title") ?? one.textContent ?? "").replace(/ · .*$/, ""));

test("with System design installed the sidebar has a section per subject", async () => {
  open("/today");
  await sectioned();
  expect(order()).toEqual([
    "Search",
    "Today",
    "Review",
    "Algorithms",
    "Problems",
    "Learn",
    "System design",
    "Cards & quizzes",
    "Learn",
    "Settings",
  ]);
  expect(label("Algorithms").getAttribute("aria-expanded")).toBe("true");
  expect(label("System design").getAttribute("aria-expanded")).toBe("true");
  // Two Learn: the tooltip says whose, as the rail has no label to.
  expect(section("Algorithms").getByRole("link", { name: "Learn" }).getAttribute("title")).toBe(
    "Learn · Algorithms",
  );
  expect(section("System design").getByRole("link", { name: "Learn" }).getAttribute("title")).toBe(
    "Learn · System design",
  );
});

test("with one subject the sidebar is as it was, and no title has a label", async () => {
  const { router } = open("/today", createMockApi());
  await screen.findByRole("heading", { level: 1, name: "Today" });
  await act(async () => {});
  expect(sidebar().queryByRole("group")).toBeNull();
  expect(sidebar().queryByRole("button", { name: /^Algorithms/ })).toBeNull();
  expect(
    sidebar()
      .getAllByRole("link")
      .map((one) => one.getAttribute("title")),
  ).toEqual(["MoreCode: Today", "Today", "Review", "Problems", "Learn", "Settings"]);
  for (const path of ["/problems", "/learn"]) {
    await act(() => router.navigate(path));
    await main().findByRole("heading", { level: 1 });
    await act(async () => {});
    expect(document.querySelector(".mc-section-label")).toBeNull();
  }
});

test("a place says its section over its title when there are sections", async () => {
  const { router } = open("/problems");
  await screen.findByRole("heading", { level: 1, name: "Problems" });
  await waitFor(() => expect(main().getByText("Algorithms")).toBeTruthy());
  const title = (name: string) => main().getByRole("heading", { level: 1, name });
  expect(title("Problems").parentElement?.previousElementSibling?.textContent).toBe("Algorithms");

  await act(() => router.navigate("/learn"));
  await waitFor(() =>
    expect(title("Learn").previousElementSibling?.textContent).toBe("Algorithms"),
  );
  await act(() => router.navigate("/sd/learn"));
  await waitFor(() =>
    expect(title("Learn").previousElementSibling?.textContent).toBe("System design"),
  );
  await act(() => router.navigate("/cards"));
  await waitFor(() =>
    expect(title("Cards & quizzes").previousElementSibling?.textContent).toBe("System design"),
  );
});

test("one item is lit, in its own section: both Learn are told apart", async () => {
  const lit = () =>
    sidebar()
      .getAllByRole("link")
      .filter((one) => one.getAttribute("aria-current"))
      .map((one) => one.getAttribute("title"));
  const { router } = open("/sd/learn");
  await sectioned();
  expect(lit()).toEqual(["Learn · System design"]);
  for (const [path, item] of [
    ["/sd/learn/caching", "Learn · System design"],
    ["/sd/learn/caching/cache-eviction", "Learn · System design"],
    ["/learn", "Learn · Algorithms"],
    ["/learn/two-pointers", "Learn · Algorithms"],
    ["/cards", "Cards & quizzes · System design"],
    ["/problems", "Problems · Algorithms"],
    ["/today", "Today"],
  ] as const) {
    await act(() => router.navigate(path));
    await main().findByRole("heading", { level: 1 });
    expect(lit(), path).toEqual([item]);
  }
});

test("a section folds to its name, and what is due in it", async () => {
  const mock = createMockApi({ subjects: BOTH });
  mock.data.reviews.clear();
  for (const problem of mock.data.problems.slice(0, 3)) {
    problem.status = "solved";
    mock.data.reviews.set(problem.slug, mockReview(0));
  }
  open("/today", mock);
  await sectioned();
  await waitFor(() =>
    expect(sidebar().getByRole("link", { name: /^Review/ }).textContent).toBe("Review3 due today"),
  );
  // Open, the label has no count.
  expect(label("Algorithms").textContent).toBe("Algorithms");

  await act(async () => fireEvent.click(label("Algorithms")));
  expect(label("Algorithms").getAttribute("aria-expanded")).toBe("false");
  expect(label("Algorithms").textContent).toBe("Algorithms3 due");
  expect(sidebar().queryByRole("link", { name: "Problems" })).toBeNull();
  // The other section is as it was.
  expect(section("System design").getByRole("link", { name: "Cards & quizzes" })).toBeTruthy();

  await act(async () => fireEvent.click(label("Algorithms")));
  expect(label("Algorithms").getAttribute("aria-expanded")).toBe("true");
  expect(sidebar().getByRole("link", { name: "Problems" })).toBeTruthy();
});

test("the fold is a setting: kept by the server, and still there after a restart", async () => {
  const mock = createMockApi({ subjects: BOTH });
  open("/today", mock);
  await sectioned();
  await act(async () => fireEvent.click(label("System design")));
  await waitFor(() => expect(mock.data.settings.folded_sections).toEqual(["system-design"]));
  expect(mock.requests).toContain("PATCH /api/settings");

  // A restart: another page on the same server.
  cleanup();
  open("/today", mock);
  await waitFor(() => expect(label("System design").getAttribute("aria-expanded")).toBe("false"));
  expect(label("Algorithms").getAttribute("aria-expanded")).toBe("true");
  expect(sidebar().queryByRole("link", { name: "Cards & quizzes" })).toBeNull();

  // Folded both, then unfolded: the list follows.
  await act(async () => fireEvent.click(label("Algorithms")));
  await waitFor(() =>
    expect(mock.data.settings.folded_sections).toEqual(["system-design", "algorithms"]),
  );
  await act(async () => fireEvent.click(label("System design")));
  await act(async () => fireEvent.click(label("Algorithms")));
  await waitFor(() => expect(mock.data.settings.folded_sections).toEqual([]));
});

test("a fold the server does not keep goes back", async () => {
  const mock = createMockApi({ subjects: BOTH });
  mock.on("PATCH /api/settings", () =>
    Promise.resolve(
      new Response(JSON.stringify({ code: "busy", message: "No." }), {
        status: 500,
        headers: { "content-type": "application/json" },
      }),
    ),
  );
  open("/today", mock);
  await sectioned();
  await act(async () => fireEvent.click(label("Algorithms")));
  await waitFor(() => expect(label("Algorithms").getAttribute("aria-expanded")).toBe("true"));
  expect(sidebar().getByRole("link", { name: "Problems" })).toBeTruthy();
});

test("in the rail a label is a line and still folds its section", async () => {
  open("/today");
  await sectioned();
  // The name stays for screen readers and the tooltip, and the chevron is drawn only in the sidebar.
  expect(label("System design").getAttribute("title")).toBe("System design");
  expect(label("System design").querySelector(".mc-side-label-name")?.textContent).toBe(
    "System design",
  );
  expect(label("System design").querySelector(".mc-side-chevron")).not.toBeNull();
});

test("System design's Learn is Learn's screen, with what is known where problems were solved", async () => {
  open("/sd/learn");
  // Its topics fold open into their parts (C6; Learn.folds.test.tsx), so it counts parts.
  await screen.findByText(
    /^4 topics in \d+ parts, easiest first\. Start with any one: read a part, then study its cards\.$/,
  );
  // Groups, in the path's order.
  expect(
    main()
      .getAllByRole("heading", { level: 2 })
      .map((one) => one.textContent),
  ).toEqual(["Foundations", "Building blocks"]);
  const rows = [...document.querySelectorAll<HTMLElement>(".mc-learn-folding")];
  expect(rows.map((one) => one.querySelector(".mc-learn-name")?.textContent)).toEqual([
    "Requirements",
    "Load balancing",
    "Caching",
    "Partitioning data",
  ]);
  // Cards known: none of Caching's five is answered.
  const caching = rows[2];
  expect(caching?.querySelector(".mc-learn-solved")?.textContent).toBe("0 of 5 known");
  expect(caching?.querySelector("a")?.getAttribute("href")).toBe("/sd/learn/caching");
  expect(main().queryByText(/solved/)).toBeNull();
  // Continue is in the first topic not started (B14), open on its first part.
  const pill = main().getByText("Continue");
  expect(rows[0]?.parentElement?.contains(pill)).toBe(true);
});

test("a part read starts a topic, but only its cards are known", async () => {
  const mock = createMockApi({ subjects: BOTH });
  open("/sd/learn/caching", mock);
  await screen.findByRole("heading", { level: 1, name: "Caching" });
  expect(main().getByText(/^Building blocks/).textContent).toMatch(/0 of 5 cards known$/);
  await act(async () => {
    await mock.fetch(new Request("http://mock/api/wiki/caching/read", { method: "PUT" }));
    await mock.fetch(new Request("http://mock/api/wiki/cache-eviction/read", { method: "PUT" }));
  });
  cleanup();
  open("/sd/learn", mock);
  const name = await main().findByRole("link", { name: "Caching" });
  const row = name.closest("li") as HTMLElement;
  expect(row.querySelector(".mc-learn-solved")?.textContent).toBe("0 of 5 known");
  // Worked on last, so the one to continue, at its next part.
  const next = main().getByRole("link", { current: "step" });
  expect(row.contains(next)).toBe(true);
  expect(next.getAttribute("href")).toBe("/sd/learn/caching/cache-invalidation");
});

test("a System design lesson names its section, and every address stays in it", async () => {
  const { router } = open("/sd/learn/caching");
  await screen.findByRole("heading", { level: 1, name: "Caching" });
  const crumbs = main().getByRole("navigation", { name: "Breadcrumb" });
  expect(crumbs.textContent).toBe("System design / Caching");
  expect(within(crumbs).getByRole("link", { name: "System design" }).getAttribute("href")).toBe(
    "/sd/learn",
  );
  // The lesson's facts: its group, read time and what it builds on, and what is known.
  const facts = main().getByText(/^Building blocks/);
  expect(facts.textContent).toMatch(/builds on Requirements.*0 of 5 cards known$/);
  expect(within(facts).getByRole("link", { name: "Requirements" }).getAttribute("href")).toBe(
    "/sd/learn/requirements",
  );
  // Its parts, the way on, and the link in its text to another page of the subject.
  const parts = main().getByRole("navigation", { name: "Parts" });
  expect(
    within(parts)
      .getAllByRole("link")
      .map((one) => one.getAttribute("href")),
  ).toEqual([
    "/sd/learn/caching",
    "/sd/learn/caching/cache-eviction",
    "/sd/learn/caching/cache-invalidation",
  ]);
  expect(main().getByRole("link", { name: "the requirements" }).getAttribute("href")).toBe(
    "/sd/learn/requirements",
  );
  const next = main().getByRole("link", { name: /^Next: Eviction/ });
  expect(next.getAttribute("href")).toBe("/sd/learn/caching/cache-eviction");
  await act(async () => fireEvent.click(next));
  await main().findByRole("link", { name: /^Next: Invalidation/ });
  await act(async () => fireEvent.click(main().getByRole("link", { name: /^Next: Invalidation/ })));
  // The last part: Read, and the next topic on the path, with no problem to solve but the cards.
  const next_topic = await main().findByRole("link", { name: /^Next topic: Partitioning data/ });
  expect(next_topic.getAttribute("href")).toBe("/sd/learn/partitioning-data");
  expect(main().queryByRole("link", { name: /^Solve/ })).toBeNull();
  // Its Practice section is its deck and quiz (S9): none of the cards is answered yet. The last
  // part's own Practice this part (P5) comes first, with the part's flashcards.
  expect(main().getByRole("link", { name: "Study cards" }).getAttribute("href")).toBe(
    "/study/system-design/caching?all=1&from=wiki&page=cache-invalidation",
  );
  const part = within(await main().findByRole("region", { name: "Practice this part" }));
  expect(part.getByRole("link", { name: /Flashcards: Invalidation/ })).toBeTruthy();
  const topic = within(main().getByRole("region", { name: "Practice this topic" }));
  expect(topic.getByRole("link", { name: /Flashcards/ })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/sd/learn/caching/cache-invalidation");
});

test("a topic System design does not have says so, with the way back to its Learn", async () => {
  open("/sd/learn/two-pointers");
  await screen.findByText("No such topic");
  expect(main().getByRole("link", { name: "See them all" }).getAttribute("href")).toBe("/sd/learn");
});

test("a part of another lesson goes to its own, in its section", async () => {
  const { router } = open("/sd/learn/requirements/cache-eviction");
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/sd/learn/caching/cache-eviction"),
  );
});

test("Cards & quizzes is a place of its own, under its section's name", async () => {
  open("/cards");
  await main().findByRole("heading", { level: 1, name: "Cards & quizzes" });
  expect(main().getByText("System design")).toBeTruthy();
  expect(await main().findByRole("tab", { name: /Flashcards/ })).toBeTruthy();
});

test("a system design page opened by its wiki address is under System design", async () => {
  open("/wiki/consistent-hashing");
  const crumbs = await screen.findByRole("navigation", { name: "Breadcrumb" });
  await waitFor(() => expect(crumbs.textContent).toMatch(/^System design \/ /));
  expect(within(crumbs).getByRole("link", { name: "System design" }).getAttribute("href")).toBe(
    "/sd/learn",
  );
});

test("the server refuses a subject no pack teaches, as System design without its pack", async () => {
  const mock = createMockApi();
  const answer = await mock.fetch(new Request("http://mock/api/path?subject=system-design"));
  expect(answer.status).toBe(404);
  expect(((await answer.json()) as { code: string }).code).toBe("unknown_subject");
  const subjects = (await (await mock.fetch(new Request("http://mock/api/subjects"))).json()) as {
    id: string;
  }[];
  expect(subjects.map((one) => one.id)).toEqual(["algorithms"]);
});
