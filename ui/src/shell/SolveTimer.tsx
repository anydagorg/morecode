import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router";
import { SolveTimer, type TimerScreenAddress } from "../solveTimer";

const SolveTimerContext = createContext<SolveTimer | null>(null);

/** The hash route as the timer's state machine names it. The wiki panel is not one of these. */
export function screenOf(pathname: string, search = ""): TimerScreenAddress {
  const problem = /^\/(?:problems|workspace)\/([^/]+)\/?$/.exec(pathname);
  if (problem?.[1]) {
    return { kind: "problem", slug: decodeURIComponent(problem[1]), search };
  }
  if (pathname === "/wiki" || pathname.startsWith("/wiki/")) return { kind: "wiki" };
  return { kind: "other" };
}

/**
 * Above the routes, so the timer outlives a problem screen while the Wiki holds it paused.
 * It ticks from the clock rather than from the ticks it saw; a throttled or missed interval
 * changes nothing.
 */
export function SolveTimerProvider({ children }: { children: ReactNode }) {
  const [timer] = useState(() => new SolveTimer());
  const { pathname, search } = useLocation();

  useEffect(() => {
    timer.visit(screenOf(pathname, search));
  }, [timer, pathname, search]);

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
