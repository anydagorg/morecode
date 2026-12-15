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

// jsdom has no modal dialog: enough of one for what the app asks of it. That a real one keeps what
// is behind it from being clicked and read is the browser's, and `desktop/e2e` sees it.
if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
    this.querySelector<HTMLElement>("button, input, a[href]")?.focus();
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
}
