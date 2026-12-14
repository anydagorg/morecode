import { BookOpen, ChartColumn, List, Route as RouteIcon, SlidersHorizontal } from "lucide-react";
import { Suspense, useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { listView } from "../screens/problems/listView";
import { sizesOf } from "../theme/sizes";
import { useTheme } from "../theme/ThemeProvider";
import { ErrorBoundary } from "./ErrorBoundary";
import { Mark } from "./Mark";
import { SandboxNoticeProvider } from "./SandboxNotice";
import { SolveTimerProvider } from "./SolveTimer";
import { Loading } from "./states";
import { TextSizeProvider } from "./TextSize";
import { UpdateButton } from "./UpdateButton";

/** Takes the theme and the sizes from the settings. Without an answer, those on screen stay. */
function useSavedTheme() {
  const api = useApi();
  const { adopt, adoptSizes } = useTheme();
  useEffect(() => {
    const controller = new AbortController();
    api.client
      .GET("/api/settings", { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        const settings = unwrap(result);
        adopt(settings.theme);
        adoptSizes(sizesOf(settings));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [api, adopt, adoptSizes]);
}

function TopBar() {
  const { pathname } = useLocation();
  // A problem is open under Problems: the tab returns to the list as it was left.
  const list = pathname.startsWith("/problems/") ? listView() : undefined;
  return (
    <header className="mc-topbar">
      <span className="mc-brand">
        <Mark />
        MoreCode
      </span>
      <nav className="mc-nav" aria-label="Main">
        <NavLink to={list ? { pathname: list.pathname, search: list.search } : "/problems"}>
          <List aria-hidden="true" />
          Problems
        </NavLink>
        <NavLink to="/roadmap">
          <RouteIcon aria-hidden="true" />
          Roadmap
        </NavLink>
        <NavLink to="/progress">
          <ChartColumn aria-hidden="true" />
          Progress
        </NavLink>
        <NavLink to="/wiki">
          <BookOpen aria-hidden="true" />
          Wiki
        </NavLink>
        <NavLink to="/settings">
          <SlidersHorizontal aria-hidden="true" />
          Settings
        </NavLink>
      </nav>
      <UpdateButton />
    </header>
  );
}

export function Shell() {
  useSavedTheme();
  const { pathname } = useLocation();
  return (
    <SolveTimerProvider>
      <SandboxNoticeProvider>
        <TextSizeProvider>
          <div className="mc-app">
            <TopBar />
            <main className="mc-main">
              <ErrorBoundary resetKey={pathname}>
                <Suspense fallback={<Loading />}>
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            </main>
          </div>
        </TextSizeProvider>
      </SandboxNoticeProvider>
    </SolveTimerProvider>
  );
}
