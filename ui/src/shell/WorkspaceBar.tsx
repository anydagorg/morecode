/*
 * A problem's own bar, in place of the sidebar (docs/design/mvp.md, "Solve"): the brand, the
 * problem's one back, "‹ Problems", "‹ Review" or "‹ Fixed window · lesson" after where the problem
 * was opened from, then, from the workspace, "/", the problem's name, its pills and its star, and
 * at the right the timer, Reset, Run and Submit, with Settings and the update button after them.
 * The workspace says what the back is (`useBarBack`) and draws what it owns in two slots of the
 * bar, through `BarPortal`, so that the bar is the shell's and its buttons are the workspace's.
 */
import { ChevronLeft } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { useApi } from "../api/context";
import { problemsAddress } from "../screens/practice/address";
import { practicePlace } from "../screens/practice/place";
import { leaveOpen } from "../screens/problems/lastOpened";
import type { ProblemBack } from "../screens/workspace/setNavigation";
import { SettingsButton } from "./SettingsButton";
import { Brand } from "./Sidebar";
import { UpdateButton } from "./UpdateButton";
import "./Sidebar.css";

type Side = "problem" | "actions";

/** What the workspace says the back is: `null` while it does not know yet; undefined, nothing said. */
type BackSaid = ProblemBack | null | undefined;

interface Slots {
  readonly elements: Readonly<Record<Side, HTMLElement | null>>;
  readonly set: Readonly<Record<Side, (element: HTMLElement | null) => void>>;
  readonly back: BackSaid;
  readonly setBack: (back: BackSaid) => void;
}

const BarSlots = createContext<Slots | null>(null);

/** Holds the bar's two slots, so that the bar and the screen under it can find each other. */
export function BarSlotsProvider({ children }: { children: ReactNode }) {
  const [problem, setProblem] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const [back, setBack] = useState<BackSaid>();
  const slots = useMemo<Slots>(
    () => ({
      elements: { problem, actions },
      set: { problem: setProblem, actions: setActions },
      back,
      setBack,
    }),
    [problem, actions, back],
  );
  return <BarSlots.Provider value={slots}>{children}</BarSlots.Provider>;
}

/** Draws `children` in the bar's slot: `problem` after "‹ Problems", `actions` at the right. */
export function BarPortal({ side, children }: { side: Side; children: ReactNode }) {
  const element = useContext(BarSlots)?.elements[side];
  return element ? createPortal(children, element) : null;
}

/**
 * The problem's back, as the workspace says it. Said before the screen has read where the problem
 * came from, it is `null` and the bar leaves the place empty; the workspace saying nothing at all,
 * the back is the list as it was left.
 */
export function useBarBack(back: ProblemBack | null) {
  const setBack = useContext(BarSlots)?.setBack;
  // Before the first paint, so that the bar never shows the list's name for a moment.
  useLayoutEffect(() => {
    setBack?.(back);
    return () => setBack?.(undefined);
  }, [setBack, back]);
}

export function WorkspaceBar() {
  const api = useApi();
  const slots = useContext(BarSlots);
  const set = slots?.set;
  const said = slots?.back;
  const back: ProblemBack | null =
    said === undefined
      ? {
          name: "Problems",
          title: "Back to Problems",
          to: problemsAddress(practicePlace(api).search),
        }
      : said;
  return (
    <header className="mc-app-bar">
      <Brand />
      <nav className="mc-app-bar-nav" aria-label="Main">
        {back && (
          <Link
            to={back.to}
            className="mc-app-bar-up"
            title={back.title}
            // Gone from the problem: the list does not offer it as the one to go back to.
            onClick={() => leaveOpen(api)}
          >
            <ChevronLeft aria-hidden="true" />
            <span className="mc-app-bar-up-name">{back.name}</span>
            {back.kind !== undefined && <span className="mc-app-bar-up-kind">· {back.kind}</span>}
          </Link>
        )}
      </nav>
      <div className="mc-app-bar-problem" ref={set?.problem ?? null} />
      <div className="mc-app-bar-end">
        <div className="mc-app-bar-actions" ref={set?.actions ?? null} />
        <SettingsButton className="mc-app-bar-settings" placement="below" />
        <UpdateButton />
      </div>
    </header>
  );
}
