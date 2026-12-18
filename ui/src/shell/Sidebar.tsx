/*
 * The sidebar (M2, B12; docs/design/mvp.md, "The sidebar"; docs/architecture/ui.md, "The sidebar"):
 * on every screen but a problem, which has its own bar (`WorkspaceBar`). The brand, Search,
 * the four places, and at the foot the update button and Settings (the page, not the quick panel,
 * which is the problem bar's). It names places only, so one item is lit at a time and it fits any
 * window height. Under 900 px of window it is a rail of icons, each
 * with its name as its tooltip and its accessible name. Each place always opens its own screen (B1):
 * Problems opens the list as it was left, and does nothing on the list itself.
 */
import { BookOpen, House, List, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { Link, NavLink, type To, useLocation } from "react-router";
import { LEARN, PROBLEMS, REVIEW, SETTINGS, TODAY } from "../addresses";
import { useApi } from "../api/context";
import { useListAddress } from "../screens/practice/place";
import { useJumpBox } from "./JumpBox";
import { Mark } from "./Mark";
import { UpdateButton } from "./UpdateButton";
import { useDueCount } from "./useDueCount";
import "./Sidebar.css";

/** The brand: the mark alone, as the app icon draws it without its tile, then the name; a link to Today. */
export function Brand() {
  return (
    <Link className="mc-brand" to={TODAY} title="MoreCode: Today">
      <Mark />
      <span className="mc-side-text">MoreCode</span>
    </Link>
  );
}

function Item({
  to,
  icon,
  name,
  badge,
  active,
  onClick,
}: {
  to: To;
  icon: ReactNode;
  name: string;
  badge?: ReactNode;
  /** Lit on more than its own address, or on less of it. */
  active?: boolean;
  onClick?: (event: MouseEvent) => void;
}) {
  const inside = (
    <>
      {icon}
      <span className="mc-side-text">{name}</span>
      {badge}
    </>
  );
  // NavLink decides `aria-current` from its own address alone.
  return active === undefined ? (
    <NavLink to={to} className="mc-side-item" title={name}>
      {inside}
    </NavLink>
  ) : (
    <Link
      to={to}
      className="mc-side-item"
      title={name}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      {inside}
    </Link>
  );
}

/** Learn is lit on its screen, on every lesson and part of one, and on a wiki page that is in none. */
const onLearn = (pathname: string) =>
  pathname === LEARN ||
  pathname.startsWith(`${LEARN}/`) ||
  pathname === "/wiki" ||
  pathname.startsWith("/wiki/");

export function Sidebar() {
  const api = useApi();
  const jump = useJumpBox();
  const { pathname } = useLocation();
  const list = useListAddress(api);
  const onList = pathname === PROBLEMS;
  const due = useDueCount(api, pathname);
  return (
    <nav className="mc-sidebar" aria-label="Main">
      <Brand />
      <button
        type="button"
        className="mc-side-item mc-side-search"
        title="Search"
        aria-keyshortcuts="Control+K"
        onClick={(event) => jump.open(event.currentTarget)}
      >
        <Search aria-hidden="true" />
        <span className="mc-side-text">Search</span>
        <span className="mc-side-kbd" aria-hidden="true">
          Ctrl K
        </span>
      </button>
      <div className="mc-side-places">
        <Item to={TODAY} icon={<House aria-hidden="true" />} name="Today" />
        <Item
          to={REVIEW}
          icon={<RotateCcw aria-hidden="true" />}
          name="Review"
          badge={
            due > 0 && (
              <span className="mc-side-badge" title={`${due} due today`}>
                {due}
                <span className="mc-sr-only"> due today</span>
              </span>
            )
          }
        />
        <Item
          to={list}
          icon={<List aria-hidden="true" />}
          name="Problems"
          active={onList}
          // Already there: nothing to open, and the list keeps its scroll and its focus.
          onClick={onList ? (event) => event.preventDefault() : undefined}
        />
        <Item
          to={LEARN}
          icon={<BookOpen aria-hidden="true" />}
          name="Learn"
          active={onLearn(pathname)}
        />
      </div>
      <div className="mc-side-foot">
        <UpdateButton />
        <Item to={SETTINGS} icon={<SlidersHorizontal aria-hidden="true" />} name="Settings" />
      </div>
    </nav>
  );
}
