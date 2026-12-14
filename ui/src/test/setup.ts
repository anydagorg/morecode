import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// How long `waitFor` and `findBy…` wait: by default 1 s, which a busy machine passes while it draws
// a screen. It only bounds a wait for what never comes, and stays under the tests' own limit
// (`vite.config.ts`), so that a failure says what was waited for.
configure({ asyncUtilTimeout: 20_000 });

// jsdom lays nothing out, and CodeMirror measures its text.
if (typeof Range !== "undefined") {
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null });
  Range.prototype.getBoundingClientRect = () => new DOMRect();
}

afterEach(() => {
  // The checks under scripts/ run in Node, without a page.
  if (typeof document === "undefined") return;
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("style");
});
