/*
 * The sidebar (M2, B12, C9; docs/design/mvp.md, "The sidebar"; docs/architecture/ui.md, "The
 * sidebar"): on every screen but a problem, which has its own bar (`WorkspaceBar`). The brand, Search,
 * Today and Review, a line, a row per subject the packs teach, and at the foot Settings and the update
 * button (the page, not the quick panel, which is the problem bar's). It names places only, so one
 * item is lit at a time and it fits any window height. Under 900 px of window it is a rail of icons,
 * each with its name as its tooltip and its accessible name.
 *
 * A subject's row is lit on its page and on its lessons, and opens the tab that was open last in it
 * (`places.ts`), Problems as it was left (B1); on the page itself it does nothing.
 */
import { House, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { Link, NavLink, type To, useLocation } from "react-router";
import { REVIEW, SETTINGS, TODAY } from "../addresses";
import { useApi } from "../api/context";
import { useJumpBox } from "./JumpBox";
import { Mark } from "./Mark";
import { placeAt, useLitSubject, useSubjectAddress } from "./places";
import { subjectIcon, useSubjectRows } from "./subjects";
import { UpdateButton } from "./UpdateButton";
import { useDueCount } from "./useDueCount";
import "./Sidebar.css";

/**
 * The brand: the mark, as the app icon draws it without its tile, then the name; a link to Today. A
 * problem's bar has the mark alone (C10), and the name is then only the link's accessible name.
 */
export function Brand({ markAlone = false }: { markAlone?: boolean }) {
  return (
    <Link
      className="mc-brand"
      to={TODAY}
      title="MoreCode: Today"
      aria-label={markAlone ? "MoreCode" : undefined}
    >
      <Mark />
      {!markAlone && <span className="mc-side-text">MoreCode</span>}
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
  /** Lit on more than its own address. */
  active?: boolean;
  onClick?: ((event: MouseEvent) => void) | undefined;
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

export function Sidebar() {
  const api = useApi();
  const jump = useJumpBox();
  const { pathname } = useLocation();
  const badge = useDueCount(api, pathname);
  const subjects = useSubjectRows();
  const lit = useLitSubject(api, pathname);
  const address = useSubjectAddress(api);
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
            badge > 0 && (
              <span className="mc-side-badge" title={`${badge} due today`}>
                {badge}
                <span className="mc-sr-only"> due today</span>
              </span>
            )
          }
        />
      </div>
      <div className="mc-side-places mc-side-subjects">
        {subjects.map(({ id, name }) => {
          const Icon = subjectIcon(id);
          // Its page is open: there is nothing to open, and the screen keeps its scroll and its focus.
          const here = placeAt(id, pathname) !== undefined;
          return (
            <Item
              key={id}
              to={address(id)}
              icon={<Icon aria-hidden="true" />}
              name={name}
              active={id === lit}
              onClick={here ? (event) => event.preventDefault() : undefined}
            />
          );
        })}
      </div>
      <div className="mc-side-foot">
        <Item to={SETTINGS} icon={<SlidersHorizontal aria-hidden="true" />} name="Settings" />
        <UpdateButton placement="over" />
      </div>
    </nav>
  );
}
