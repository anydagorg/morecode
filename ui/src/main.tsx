import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/fira-code/400.css";
import "@fontsource/fira-code/500.css";
import "./styles/shell.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createHashRouter } from "react-router";
import { App } from "./App";
import { createApi, type Fetch } from "./api/client";
import { routes } from "./routes";
import { cachedSizes, withTextSize } from "./theme/sizes";
import { cachedChoice, resolveTheme, systemPrefersDark } from "./theme/themes";
import { applyTheme } from "./theme/vars";

/** `npm run dev:mock`. A build leaves the mock server out. */
async function mockFetch(): Promise<Fetch | undefined> {
  if (import.meta.env.MODE !== "mock") return undefined;
  const { createMockApi, sandbox } = await import("./api/mock");
  const params = new URLSearchParams(location.search);
  // `?progress=empty`, `single`, `stress` or `full` before the `#`: the history to open with.
  const wanted = params.get("progress");
  const progress =
    wanted === "empty" || wanted === "single" || wanted === "stress" || wanted === "full"
      ? wanted
      : undefined;
  // `?subjects=one` before the `#`: Algorithms alone, as a release build has it.
  const mock = createMockApi({
    progress,
    subjects: params.get("subjects") === "one" ? "one" : "two",
  });
  // `?sandbox=degraded` (or `container`) before the `#`: the machine reports that level.
  const level = params.get("sandbox");
  if (level === "degraded" || level === "container") mock.data.machine.sandbox = sandbox(level);
  return mock.fetch;
}

async function start() {
  const element = document.getElementById("root");
  if (!element) throw new Error("index.html has no #root element");
  applyTheme(withTextSize(resolveTheme(cachedChoice(), systemPrefersDark()), cachedSizes().app));
  const fetch = await mockFetch();
  createRoot(element).render(
    <StrictMode>
      <App api={createApi(fetch ? { fetch } : {})} router={createHashRouter(routes)} />
    </StrictMode>,
  );
}

void start();
