import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  // The checks under scripts/ run in Node, without a page.
  if (typeof document === "undefined") return;
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("style");
});
