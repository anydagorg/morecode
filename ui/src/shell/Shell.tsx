import { Suspense, useEffect, useReducer, useRef } from "react";
import { Outlet, useLocation } from "react-router";
import { isSessionPath } from "../addresses";
import { unwrap } from "../api/client";
import { useApi } from "../api/context";
import { setFoldedSections } from "../foldedSections";
import { setOpenDecks } from "../openDecks";
import { setOpenTopics } from "../openTopics";
import { PROBLEM_PATH } from "../screens/practice/address";
import { visitedProblems } from "../screens/problems/lastOpened";
import { primaryOf } from "../theme/primary";
import { sizesOf } from "../theme/sizes";
import { useTheme } from "../theme/ThemeProvider";
import { setTimerOnTyping } from "../timerOnTyping";
import { DataVersionProvider, useDataVersion } from "./dataChange";
import { ErrorBoundary } from "./ErrorBoundary";
import { useHistoryNavigation } from "./historyNavigation";
import { JumpBoxProvider } from "./JumpBox";
import { keepPlaces, restorePlaces, setRememberPlace, startedPlaces } from "./keptPlaces";
import { ReferrerProvider } from "./referrer";
import { SandboxNoticeProvider } from "./SandboxNotice";
import { Sidebar } from "./Sidebar";
import { SolveTimerProvider } from "./SolveTimer";
import { leadsToStart } from "./StartPlace";
import { Loading } from "./states";
import { SubjectsProvider } from "./subjects";
import { TextSizeProvider } from "./TextSize";
import { BarSlotsProvider, WorkspaceBar } from "./WorkspaceBar";

/** Takes the theme and the sizes from the settings. Without an answer, those on screen stay. */
function useSavedTheme() {
  const api = useApi();
  const { adopt, adoptSizes, adoptPrimary } = useTheme();
  useEffect(() => {
    const controller = new AbortController();
    api.client
      .GET("/api/settings", { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        const settings = unwrap(result);
        adopt(settings.theme);
        adoptSizes(sizesOf(settings));
        adoptPrimary(primaryOf(settings.primary));
        setRememberPlace(api, settings.remember_place);
        setTimerOnTyping(api, settings.timer_on_typing);
        setFoldedSections(api, settings.folded_sections);
        setOpenDecks(api, settings.open_decks);
        setOpenTopics(api, settings.open_topics);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [api, adopt, adoptSizes, adoptPrimary]);
}

/**
 * Keeps the list's place while the setting asks for it. At `#/` the start (`StartPlace`) first
 * restores the kept places; at `#/today`, which a reload of the browser leaves the address at, and
 * at the old address that leads to it (`#/progress`), they are restored here, behind the screen,
 * and the sidebar asked again when they are back. Anywhere else there is none to restore.
 */
function useKeptPlaces() {
  const api = useApi();
  const { pathname } = useLocation();
  const opened = useRef(pathname);
  const [, restored] = useReducer((times: number) => times + 1, 0);
  useEffect(() => {
    const controller = new AbortController();
    if (leadsToStart(opened.current)) {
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

/** Every move to a problem makes it the one last opened (`lastOpened`), whatever led there. */
function useOpenedProblems() {
  const api = useApi();
  const { pathname, search } = useLocation();
  useEffect(() => visitedProblems(api, pathname, search), [api, pathname, search]);
}

/** The sidebar, read again each time the whole data changed (Reset, Import). */
function SidebarAgain() {
  return <Sidebar key={useDataVersion()} />;
}

export function Shell() {
  useSavedTheme();
  useKeptPlaces();
  useOpenedProblems();
  useHistoryNavigation();
  const { pathname } = useLocation();
  // A problem, a card session and a quiz have a bar of their own; every other screen the sidebar.
  const problem = PROBLEM_PATH.test(pathname) || isSessionPath(pathname);
  return (
    <SolveTimerProvider>
      <SandboxNoticeProvider>
        <TextSizeProvider>
          <DataVersionProvider>
            <SubjectsProvider>
              <JumpBoxProvider>
                <BarSlotsProvider>
                  <ReferrerProvider>
                    <div className={problem ? "mc-app mc-app-problem" : "mc-app"}>
                      {problem ? <WorkspaceBar /> : <SidebarAgain />}
                      <main className="mc-main">
                        <ErrorBoundary resetKey={pathname}>
                          <Suspense fallback={<Loading />}>
                            <Outlet />
                          </Suspense>
                        </ErrorBoundary>
                      </main>
                    </div>
                  </ReferrerProvider>
                </BarSlotsProvider>
              </JumpBoxProvider>
            </SubjectsProvider>
          </DataVersionProvider>
        </TextSizeProvider>
      </SandboxNoticeProvider>
    </SolveTimerProvider>
  );
}
