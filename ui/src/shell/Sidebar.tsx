/*
 * The sidebar (M2, M3; docs/design/mvp.md, "The sidebar"; docs/architecture/ui.md, "The sidebar"):
 * on every screen but a problem, which has its own bar (`WorkspaceBar`). The brand, Search problems,
 * the four places, the learning path, and at the foot the update button and Settings (the page, not
 * the quick panel, which is the problem bar's). Under 900 px
 * of window it is a rail of icons, each with its name as its tooltip and its accessible name.
 */
import { BookOpen, House, List, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { LEARN, REVIEW, SETTINGS, TODAY } from "../addresses";
import { useApi } from "../api/context";
import { StatusDot } from "../components/StatusDot";
import { useJumpBox } from "./JumpBox";
import { atLesson, useDueCount, useLearningPath } from "./learningPath";
import { Mark } from "./Mark";
import { usePracticeTab } from "./practiceTab";
import { UpdateButton } from "./UpdateButton";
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
}: {
  to: string;
  icon: ReactNode;
  name: string;
  badge?: ReactNode;
  /** Lit on more than its own address. */
  active?: boolean;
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
    <Link to={to} className="mc-side-item" title={name} aria-current={active ? "page" : undefined}>
      {inside}
    </Link>
  );
}

/** Learn is lit on the learning path, on every lesson, and on a wiki page that is in none. */
const onLearn = (pathname: string) =>
  pathname === LEARN ||
  pathname.startsWith(`${LEARN}/`) ||
  pathname === "/wiki" ||
  pathname.startsWith("/wiki/");

export function Sidebar() {
  const api = useApi();
  const jump = useJumpBox();
  const { pathname } = useLocation();
  const problems = usePracticeTab();
  const due = useDueCount(api, pathname);
  const path = useLearningPath(api, pathname);
  return (
    <nav className="mc-sidebar" aria-label="Main">
      <Brand />
      <button
        type="button"
        className="mc-side-item mc-side-search"
        title="Search problems"
        aria-keyshortcuts="Control+K"
        onClick={(event) => jump.open(event.currentTarget)}
      >
        <Search aria-hidden="true" />
        <span className="mc-side-text">Search problems</span>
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
        <Link
          to={problems.to}
          className="mc-side-item"
          title={problems.title ?? "Problems"}
          aria-current={problems.active ? "page" : undefined}
          onClick={problems.onPress}
        >
          <List aria-hidden="true" />
          <span className="mc-side-text">Problems</span>
        </Link>
        <Item
          to={LEARN}
          icon={<BookOpen aria-hidden="true" />}
          name="Learn"
          active={onLearn(pathname)}
        />
      </div>
      {path && path.topics.length > 0 && (
        <section className="mc-side-path" aria-labelledby="mc-side-path-label">
          <h2 id="mc-side-path-label" className="mc-side-label">
            Learning path
          </h2>
          <ol>
            {path.topics.map((topic) => (
              <li key={topic.name}>
                <Link
                  to={topic.to}
                  className="mc-side-topic"
                  data-current={topic.current || undefined}
                  aria-current={atLesson(pathname, topic.to) || undefined}
                >
                  <StatusDot status={topic.status} />
                  <span className="mc-side-topic-name">
                    {topic.number}. {topic.name}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <Link to={LEARN} className="mc-side-all">
            See all {path.total} topics
          </Link>
        </section>
      )}
      <div className="mc-side-foot">
        <UpdateButton />
        <Item to={SETTINGS} icon={<SlidersHorizontal aria-hidden="true" />} name="Settings" />
      </div>
    </nav>
  );
}
