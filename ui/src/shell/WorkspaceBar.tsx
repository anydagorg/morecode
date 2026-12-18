/*
 * A problem's own bar, in place of the sidebar (docs/design/mvp.md, "Solve"): the brand, "‹
 * Problems", which goes up to where the problem was opened from (`practiceTab.ts`), then, from the
 * workspace, "/", the problem's name, its pills and its star, and at the right the timer, Reset, Run
 * and Submit, with Settings and the update button after them. The workspace draws what it owns in
 * two slots of the bar, through `BarPortal`, so that the bar is the shell's and its buttons are the
 * workspace's.
 */
import { ChevronLeft } from "lucide-react";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { usePracticeTab } from "./practiceTab";
import { SettingsButton } from "./SettingsButton";
import { Brand } from "./Sidebar";
import { UpdateButton } from "./UpdateButton";
import "./Sidebar.css";

type Side = "problem" | "actions";

interface Slots {
  readonly elements: Readonly<Record<Side, HTMLElement | null>>;
  readonly set: Readonly<Record<Side, (element: HTMLElement | null) => void>>;
}

const BarSlots = createContext<Slots | null>(null);

/** Holds the bar's two slots, so that the bar and the screen under it can find each other. */
export function BarSlotsProvider({ children }: { children: ReactNode }) {
  const [problem, setProblem] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const slots = useMemo<Slots>(
    () => ({
      elements: { problem, actions },
      set: { problem: setProblem, actions: setActions },
    }),
    [problem, actions],
  );
  return <BarSlots.Provider value={slots}>{children}</BarSlots.Provider>;
}

/** Draws `children` in the bar's slot: `problem` after "‹ Problems", `actions` at the right. */
export function BarPortal({ side, children }: { side: Side; children: ReactNode }) {
  const element = useContext(BarSlots)?.elements[side];
  return element ? createPortal(children, element) : null;
}

export function WorkspaceBar() {
  const problems = usePracticeTab();
  const set = useContext(BarSlots)?.set;
  return (
    <header className="mc-app-bar">
      <Brand />
      <nav className="mc-app-bar-nav" aria-label="Main">
        <Link
          to={problems.to}
          className="mc-app-bar-up"
          title={problems.title ?? "Problems"}
          onClick={problems.onPress}
        >
          <ChevronLeft aria-hidden="true" />
          Problems
        </Link>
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
