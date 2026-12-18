import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router";
import { SolveTimer, type TimerScreenAddress } from "../solveTimer";

const SolveTimerContext = createContext<SolveTimer | null>(null);

/**
 * The hash route as the timer's state machine names it, or `null` for an address that only leads on
 * to another. The wiki panel and the settings dialog are not screens.
 */
export function screenOf(pathname: string): TimerScreenAddress | null {
  // The old addresses are here too: they are redirected within a frame, and mean the same.
  const problem = /^\/(?:practice|problems|workspace)\/([^/]+)\/?$/.exec(pathname);
  if (problem?.[1]) return { kind: "problem", slug: decodeURIComponent(problem[1]) };
  if (pathname === "/practice" || pathname === "/problems" || pathname === "/workspace") {
    return { kind: "list" };
  }
  // `#/home` and `#/progress` lead on to Today, and `#/roadmap` to Learn.
  if (["/", "/settings", "/home", "/progress"].includes(pathname)) return null;
  if (pathname.startsWith("/roadmap")) return null;
  return { kind: "away" };
}

/**
 * Above the routes, so the timer outlives a problem screen while another one holds it paused.
 * It ticks from the clock rather than from the ticks it saw; a throttled or missed interval
 * changes nothing.
 */
export function SolveTimerProvider({ children }: { children: ReactNode }) {
  const [timer] = useState(() => new SolveTimer());
  const { pathname } = useLocation();

  useEffect(() => {
    const screen = screenOf(pathname);
    if (screen) timer.visit(screen);
  }, [timer, pathname]);

  useEffect(() => {
    const interval = window.setInterval(() => timer.tick(), 250);
    const onVisibility = () => {
      if (document.visibilityState === "visible") timer.tick();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [timer]);

  return <SolveTimerContext value={timer}>{children}</SolveTimerContext>;
}

export function useSolveTimer(): SolveTimer {
  const timer = useContext(SolveTimerContext);
  if (!timer) throw new Error("useSolveTimer needs a SolveTimerProvider above it");
  return timer;
}
