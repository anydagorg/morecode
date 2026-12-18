import { EditorView } from "@codemirror/view";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "../App";
import { createApi } from "../api/client";
import { createMockApi } from "../api/mock";
import { routes } from "../routes";

test("typing in a 300-line file takes under 16 ms a keystroke", async () => {
  const mock = createMockApi();
  const lines = Array.from({ length: 100 }, (_, i) =>
    [
      `def window_${i}(s: str, left: int = ${i}) -> int:`,
      `    seen = {c: n for n, c in enumerate(s) if c != "${i}"}  # ${i}`,
      "    return max(seen.values(), default=left)",
    ].join("\n"),
  ).join("\n");
  mock.data.drafts.set("longest-substring", { code: lines, saved_at: 1 });
  const router = createMemoryRouter(routes, { initialEntries: ["/problems/longest-substring"] });
  render(<App api={createApi({ baseUrl: "http://mock", fetch: mock.fetch })} router={router} />);
  // The tabs are drawn before the effect that makes the editor has run.
  await screen.findByRole("tablist", { name: "Problem" });
  const view = await waitFor(() => {
    const editor = document.querySelector<HTMLElement>(".cm-editor");
    const found = editor && EditorView.findFromDOM(editor);
    if (!found) throw new Error("There is no editor");
    return found;
  });
  expect(view.state.doc.lines).toBe(300);

  const times: number[] = [];
  let at = view.state.doc.line(150).to;
  for (let i = 0; i < 120; i += 1) {
    const before = performance.now();
    act(() =>
      view.dispatch({
        changes: { from: at, insert: "x" },
        selection: { anchor: at + 1 },
        userEvent: "input.type",
      }),
    );
    // The first ones only warm the code up.
    if (i >= 20) times.push(performance.now() - before);
    at += 1;
  }
  // As in the Problems test: the machine's other work only adds time, so take the lower quartile.
  const typical = times.sort((a, b) => a - b)[Math.floor(times.length / 4)] ?? Number.NaN;
  console.info(`keystroke in a 300-line file: ${typical.toFixed(2)} ms`);
  expect(typical).toBeLessThan(16);
});
