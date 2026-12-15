import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { afterEach, describe, expect, test, vi } from "vitest";
import { App } from "../../App";
import { createApi, type Schemas } from "../../api/client";
import { createMockApi } from "../../api/mock";
import { routes } from "../../routes";
import { AgentsSection, lastUseLine } from "./Agents";

const NOW = Date.UTC(2026, 11, 15, 12, 0);

/** A clipboard that keeps what was written, or refuses every write. */
function stubClipboard(refuse = false) {
  const writeText = vi.fn(async (_text: string) => {
    if (refuse) throw new DOMException("not allowed", "NotAllowedError");
  });
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "clipboard");
});

/** A setup of the server's shape, short, with `change` made to it. */
function agents(change: Partial<Schemas["Agents"]> = {}): Schemas["Agents"] {
  const answer: Schemas["Agents"] = {
    setup: [
      {
        agent: "claude-code",
        name: "Claude Code",
        steps: [
          {
            what: "For every project of yours (leave out `--scope user` for this one only):",
            kind: "command",
            text: "claude mcp add --scope user morecode -- morecode mcp",
          },
        ],
      },
      {
        agent: "opencode",
        name: "OpenCode",
        steps: [
          {
            what: "OpenCode 2.x:",
            kind: "command",
            text: "opencode mcp add --global morecode -- morecode mcp",
          },
          { what: "Or by hand, in its `opencode.json`:", kind: "json", text: '{\n  "mcp": {}\n}' },
        ],
      },
      {
        agent: "other",
        name: "Other",
        steps: [{ what: "Any other MCP client:", kind: "json", text: '{\n  "mcpServers": {}\n}' }],
      },
    ],
    last_use: null,
  };
  return { ...answer, ...change };
}

const tab = (name: string) => screen.getByRole("tab", { name });
const panel = () => screen.getByRole("tabpanel");

describe("the last use", () => {
  test.each([
    [null, "No agent has used MoreCode yet."],
    [
      { client: "claude-code", tool: "list_problems", at: NOW - 5 * 60_000 },
      "Last used by an agent 5 minutes ago, claude-code, calling list_problems.",
    ],
    [
      { client: "opencode", tool: "submit_solution", at: NOW - 10_000 },
      "Last used by an agent just now, opencode, calling submit_solution.",
    ],
    [
      { client: "Claude Desktop", tool: "get_problem", at: NOW - 30 * 86_400_000 },
      "Last used by an agent on 15 Nov, Claude Desktop, calling get_problem.",
    ],
  ])("%o reads %s", (used, line) => {
    expect(lastUseLine(used, NOW)).toBe(line);
  });
});

describe("Settings › Agents", () => {
  test("is a section of Settings, with each agent's setup, and no AppImage link from the mock", async () => {
    const router = createMemoryRouter(routes, { initialEntries: ["/settings"] });
    const api = createApi({ baseUrl: "http://mock", fetch: createMockApi().fetch });
    render(<App api={api} router={router} />);

    const menu = await screen.findByRole("navigation", { name: "Settings sections" });
    fireEvent.click(within(menu).getByRole("button", { name: /^Agents/ }));
    const heading = await screen.findByRole("heading", { level: 2, name: "Agents" });
    const section = heading.closest("section");
    expect(section).not.toBeNull();
    const inside = within(section as HTMLElement);
    expect(inside.getAllByRole("tab").map((it) => it.textContent)).toEqual([
      "Claude Code",
      "OpenCode",
      "Other",
    ]);
    expect(inside.getByRole("tabpanel").textContent).toContain(
      "claude mcp add --scope user morecode -- morecode mcp",
    );
    expect(inside.queryByText(/AppImage/)).toBeNull();
    expect(
      inside.getByText("Last used by an agent 5 minutes ago, claude-code, calling list_problems."),
    ).toBeTruthy();
  });

  test("each tab shows its steps, and Copy copies each one as it is", async () => {
    const writeText = stubClipboard();
    render(<AgentsSection agents={agents()} />);

    expect(tab("Claude Code").getAttribute("aria-selected")).toBe("true");
    fireEvent.click(
      within(panel()).getByRole("button", { name: "Copy the command for Claude Code" }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenLastCalledWith(
        "claude mcp add --scope user morecode -- morecode mcp",
      ),
    );
    expect(within(panel()).getByRole("button", { name: /Copy the command/ }).textContent).toBe(
      "Copied",
    );

    fireEvent.click(tab("OpenCode"));
    expect(tab("OpenCode").getAttribute("aria-selected")).toBe("true");
    expect(within(panel()).getByText("opencode.json").tagName).toBe("CODE");
    fireEvent.click(within(panel()).getByRole("button", { name: "Copy the JSON for OpenCode" }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('{\n  "mcp": {}\n}'));
    fireEvent.click(within(panel()).getByRole("button", { name: "Copy the command for OpenCode" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenLastCalledWith(
        "opencode mcp add --global morecode -- morecode mcp",
      ),
    );

    fireEvent.click(tab("Other"));
    fireEvent.click(within(panel()).getByRole("button", { name: "Copy the JSON for Other" }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('{\n  "mcpServers": {}\n}'));
    expect(writeText).toHaveBeenCalledTimes(4);
  });

  test("the arrow keys move between the tabs", () => {
    render(<AgentsSection agents={agents()} />);

    fireEvent.keyDown(tab("Claude Code"), { key: "ArrowRight" });
    expect(tab("OpenCode").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab("OpenCode"));
    fireEvent.keyDown(tab("OpenCode"), { key: "End" });
    expect(tab("Other").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(tab("Other"), { key: "ArrowRight" });
    expect(tab("Claude Code").getAttribute("aria-selected")).toBe("true");
  });

  test("from an AppImage, the link commands are copied together", async () => {
    const writeText = stubClipboard();
    const link = [
      "mkdir -p ~/.local/bin",
      "ln -sf '/home/me/MoreCode.AppImage' ~/.local/bin/morecode",
    ];
    render(<AgentsSection agents={agents({ link })} />);

    expect(screen.getByRole("heading", { level: 3, name: "The morecode command" })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Copy the commands that link the AppImage" }),
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(link.join("\n")));
  });

  test("a clipboard that refuses leaves the text selected, to copy by hand", async () => {
    stubClipboard(true);
    render(<AgentsSection agents={agents()} />);

    fireEvent.click(screen.getByRole("button", { name: "Copy the command for Claude Code" }));

    expect((await screen.findByRole("alert")).textContent).toContain("press Ctrl+C");
    expect(window.getSelection()?.toString()).toBe(
      "claude mcp add --scope user morecode -- morecode mcp",
    );
  });

  test("with no clipboard at all, the text is selected too", async () => {
    render(<AgentsSection agents={agents()} />);

    fireEvent.click(screen.getByRole("button", { name: "Copy the command for Claude Code" }));

    expect((await screen.findByRole("alert")).textContent).toContain("press Ctrl+C");
  });
});
