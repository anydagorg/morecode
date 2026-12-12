import { BookOpen, List, Route as RouteIcon, SlidersHorizontal } from "lucide-react";
import { Suspense, useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { listView } from "../screens/problems/listView";
import { useTheme } from "../theme/ThemeProvider";
import { ErrorBoundary } from "./ErrorBoundary";
import { Mark } from "./Mark";
import { SandboxNoticeProvider } from "./SandboxNotice";
import { SolveTimerProvider } from "./SolveTimer";
import { Loading } from "./states";
import { UpdateButton } from "./UpdateButton";

/** Takes the theme from the settings. Without an answer, the one on screen stays. */
function useSavedTheme() {
  const api = useApi();
  const { adopt } = useTheme();
  useEffect(() => {
    const controller = new AbortController();
    api.client
      .GET("/api/settings", { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) adopt(unwrap(result).theme);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [api, adopt]);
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
      </SandboxNoticeProvider>
    </SolveTimerProvider>
  );
}
