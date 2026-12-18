import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi, type Schemas } from "../api/client";
import { createMockApi, refuse, sandbox } from "../api/mock";
import { routes } from "../routes";

async function open(
  path: string,
  level: Schemas["Sandbox"]["level"] | "unknown",
  ready: () => Promise<unknown>,
) {
  const mock = createMockApi();
  if (level === "unknown") {
    mock.on("GET /api/machine", () => refuse(500, "internal", "The machine could not be read"));
  } else {
    mock.data.machine.sandbox = sandbox(level);
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  await ready();
  // The level is read beside the screen: wait until the machine has been asked about.
  await waitFor(() => expect(mock.requests).toContain("GET /api/machine"));
  return { mock, router };
}

const problems = (level: Schemas["Sandbox"]["level"] | "unknown") =>
  open("/problems", level, () => screen.findByRole("table"));
const problem = (level: Schemas["Sandbox"]["level"] | "unknown") =>
  open("/problems/longest-substring", level, () =>
    screen.findByRole("tablist", { name: "Problem" }),
  );

const notice = () => screen.queryByRole("region", { name: "Sandbox warning" });
const shown = () => screen.findByRole("region", { name: "Sandbox warning" });
const dismiss = () =>
  act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Dismiss the sandbox warning" })),
  );
/** What the screens do after the machine's answer has had time to arrive. */
const settled = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));

test("a degraded sandbox is said on the Problems screen, with what a run can reach", async () => {
  await problems("degraded");
  const region = await shown();
  expect(region.textContent).toContain("The sandbox is degraded");
  expect(region.textContent).toContain("read the files this user can read");
  expect(region.textContent).toContain("reach local sockets");
  // A link to the report, not the report itself.
  const link = screen.getByRole("link", { name: "See the sandbox report in Settings" });
  expect(link.getAttribute("href")).toBe("/settings");
});

test("a degraded sandbox is said on the problem page, beside Run and Submit", async () => {
  await problem("degraded");
  const region = await shown();
  // Run and Submit are in the bar; the notice is the first thing in the code's pane, above the editor.
  expect(within(screen.getByRole("banner")).getByRole("button", { name: "Submit" })).toBeTruthy();
  expect(screen.getByRole("region", { name: "Solution" }).firstElementChild).toBe(region);
  const editor = document.querySelector(".cm-editor") as Node;
  expect(region.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test.each(["full", "container"] as const)(
  "a %s sandbox shows no notice on Problems",
  async (level) => {
    await problems(level);
    await settled();
    expect(notice()).toBeNull();
  },
);

test.each(["full", "container"] as const)(
  "a %s sandbox shows no notice on the problem page",
  async (level) => {
    await problem(level);
    await settled();
    expect(notice()).toBeNull();
  },
);

test("with no answer about the machine there is no notice", async () => {
  await problems("unknown");
  await settled();
  expect(notice()).toBeNull();
  expect(screen.getByRole("table")).toBeTruthy();
});

test("dismissing it removes it, and it stays away on the other screen", async () => {
  const { router } = await problems("degraded");
  await shown();
  await dismiss();
  expect(notice()).toBeNull();

  await act(async () => void (await router.navigate("/problems/longest-substring")));
  await screen.findByRole("tablist", { name: "Problem" });
  await settled();
  expect(notice()).toBeNull();

  await act(async () => void (await router.navigate("/problems")));
  await screen.findByRole("table");
  await settled();
  expect(notice()).toBeNull();
});

test("it follows you from the Problems screen to the problem until it is dismissed", async () => {
  const { router } = await problems("degraded");
  await shown();
  await act(async () => void (await router.navigate("/problems/longest-substring")));
  await screen.findByRole("tablist", { name: "Problem" });
  expect(await shown()).toBeTruthy();
  expect(screen.getAllByRole("region", { name: "Sandbox warning" })).toHaveLength(1);
});

test("the link opens Settings at This machine, over the screen it is on", async () => {
  const { router } = await problems("degraded");
  await shown();
  const link = screen.getByRole("link", { name: "See the sandbox report in Settings" });
  await act(async () => fireEvent.click(link));
  const heading = await screen.findByRole("heading", { level: 2, name: "This machine" });
  await waitFor(() => expect(document.activeElement).toBe(heading));
  expect(screen.getByRole("dialog", { name: "Settings" }).contains(heading)).toBe(true);
  expect(screen.getByText("Full report")).toBeTruthy();
  expect(router.state.location.pathname).toBe("/problems");

  await act(async () => fireEvent.keyDown(heading, { key: "Escape" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(link);
});
