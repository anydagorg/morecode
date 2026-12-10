import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { App } from "./App";

test("the app renders its name", () => {
  expect(renderToStaticMarkup(<App />)).toBe("<h1>MoreCode</h1>");
});
