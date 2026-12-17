import { BookOpen, ChartColumn, House, List, SlidersHorizontal } from "lucide-react";
import { Suspense, useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import {
  PRACTICE,
  PROBLEM_PATH,
  practiceAddress,
  practiceParams,
  readRoadmap,
  readView,
} from "../screens/practice/address";
import { practicePlace } from "../screens/practice/place";
import { NO_FILTERS } from "../screens/problems/filters";
import { lastOpened, visitedProblems } from "../screens/problems/lastOpened";
import { readOrigin } from "../screens/problems/origin";
import { wikiPath } from "../screens/wiki/links";
import { sizesOf } from "../theme/sizes";
import { useTheme } from "../theme/ThemeProvider";
import { ErrorBoundary } from "./ErrorBoundary";
import { useHistoryNavigation } from "./historyNavigation";
import { keepPlaces, restorePlaces, setRememberPlace, startedPlaces } from "./keptPlaces";
import { Mark } from "./Mark";
import { QuickSettings } from "./QuickSettings";
import { SandboxNoticeProvider } from "./SandboxNotice";
import { SettingsProvider, useRememberPlace, useSettings } from "./SettingsDialog";
import { SolveTimerProvider } from "./SolveTimer";
import { START } from "./StartPlace";
import { Loading } from "./states";
import { TextSizeProvider } from "./TextSize";
import { UpdateButton } from "./UpdateButton";
import "./TopBar.css";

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
        setRememberPlace(api, settings.remember_place);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [api, adopt, adoptSizes]);
}

/**
 * Where the Practice tab leads. From the screen itself it goes to the same view with no set,
 * filters or topic (the roadmap stays the one it is), and from a problem to the place as it was
 * left, whichever view that is. From any other screen it leads to where you last were under it:
 * the open problem, kept until another is opened, or the place. Going up one level is #384.
 */
function usePracticeTab() {
  const api = useApi();
  const { pathname, search } = useLocation();
  // Told of every move, for the next screen's tab.
  useEffect(() => visitedProblems(api, pathname, search), [api, pathname, search]);
  const params = new URLSearchParams(search);
  // Lit on any problem, whatever it was opened from.
  const onProblem = PROBLEM_PATH.test(pathname);
  if (pathname === PRACTICE) {
    const to = practiceAddress(practiceParams(NO_FILTERS, readView(params), readRoadmap(params)));
    return { to, active: true };
  }
  const open = onProblem ? undefined : lastOpened(api);
  if (open) {
    return {
      to: { pathname: open.pathname, search: open.search },
      title: `Back to ${open.title ?? open.slug}`,
      active: false,
    };
  }
  return { to: practiceAddress(practicePlace(api).search), active: onProblem };
}

/**
 * Where the Wiki tab leads: from a problem that was opened from a wiki page, back to that page;
 * anywhere else to the wiki.
 */
function useWikiTab(): string {
  const { pathname, search } = useLocation();
  if (!PROBLEM_PATH.test(pathname)) return "/wiki";
  const origin = readOrigin(new URLSearchParams(search));
  return origin?.from === "wiki" ? wikiPath(origin.page) : "/wiki";
}

/**
 * Keeps the place Practice remembers while the setting asks for it. At `#/` the start
 * (`StartPlace`) first restores the kept places; at `#/home`, which a reload of the browser leaves
 * the address at, they are restored here, behind the screen, and the tabs asked again when they are
 * back. Anywhere else there is none to restore.
 */
function useKeptPlaces() {
  const api = useApi();
  const { pathname } = useLocation();
  const opened = useRef(pathname);
  const [, restored] = useReducer((times: number) => times + 1, 0);
  useEffect(() => {
    const controller = new AbortController();
    if (opened.current === START) {
      void restorePlaces(api, controller.signal).then(() => {
        if (!controller.signal.aborted) restored();
      });
    } else if (opened.current !== "/") {
      startedPlaces(api);
    }
    const stop = keepPlaces(api);
    return () => {
      controller.abort();
      stop();
    };
  }, [api]);
}

function TopBar() {
  const settings = useSettings();
  const practice = usePracticeTab();
  const wiki = useWikiTab();
  const button = useRef<HTMLButtonElement>(null);
  const [quick, setQuick] = useState(false);
  const closeQuick = useCallback(() => setQuick(false), []);
  return (
    <header className="mc-topbar">
      <span className="mc-brand">
        <Mark />
        MoreCode
      </span>
      <nav className="mc-nav" aria-label="Main">
        <NavLink to={START}>
          <House aria-hidden="true" />
          Home
        </NavLink>
        <Link
          to={practice.to}
          title={practice.title}
          aria-current={practice.active ? "page" : undefined}
        >
          <List aria-hidden="true" />
          Practice
        </Link>
        <NavLink to={wiki}>
          <BookOpen aria-hidden="true" />
          Wiki
        </NavLink>
        <NavLink to="/progress">
          <ChartColumn aria-hidden="true" />
          Progress
        </NavLink>
      </nav>
      <div className="mc-topbar-end">
        <button
          ref={button}
          type="button"
          className="mc-topbar-settings"
          data-settings-button
          aria-haspopup="dialog"
          aria-expanded={quick}
          aria-controls={quick ? "mc-quick-settings" : undefined}
          title="Settings"
          onClick={() => setQuick((open) => !open)}
        >
          <SlidersHorizontal aria-hidden="true" />
          <span className="mc-topbar-settings-text">Settings</span>
        </button>
        {quick && button.current && (
          <QuickSettings
            anchor={button.current}
            onClose={closeQuick}
            onAll={() => {
              setQuick(false);
              settings.open(undefined, button.current ?? undefined);
            }}
          />
        )}
        <UpdateButton />
      </div>
    </header>
  );
}

export function Shell() {
  useSavedTheme();
  useRememberPlace();
  useKeptPlaces();
  useHistoryNavigation();
  const { pathname } = useLocation();
  return (
    <SolveTimerProvider>
      <SandboxNoticeProvider>
        <TextSizeProvider>
          <SettingsProvider>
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
          </SettingsProvider>
        </TextSizeProvider>
      </SandboxNoticeProvider>
    </SolveTimerProvider>
  );
}
