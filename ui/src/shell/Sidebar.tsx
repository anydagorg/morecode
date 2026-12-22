/*
 * The sidebar (M2, B12, S1; docs/design/mvp.md, "The sidebar" and "System design";
 * docs/architecture/ui.md, "The sidebar"): on every screen but a problem, which has its own bar
 * (`WorkspaceBar`). The brand, Search, the places, and at the foot the update button and Settings
 * (the page, not the quick panel, which is the problem bar's). It names places only, so one item is
 * lit at a time and it fits any window height. Under 900 px of window it is a rail of icons, each
 * with its name as its tooltip and its accessible name. Each place always opens its own screen (B1):
 * Problems opens the list as it was left, and does nothing on the list itself.
 *
 * With one subject the places are Today, Review, Problems and Learn. With more (S1) Today and
 * Review stay on top and each subject has a section of its own below them, whose label folds it to
 * its name and what is due in it; the fold is the setting `folded_sections`.
 */
import {
  BookOpen,
  ChevronDown,
  House,
  Layers,
  List,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { useId } from "react";
import { Link, NavLink, type To, useLocation } from "react-router";
import {
  ALGORITHMS,
  CARDS,
  LEARN,
  PROBLEMS,
  REVIEW,
  SD_LEARN,
  SETTINGS,
  type SubjectId,
  SYSTEM_DESIGN,
  TODAY,
} from "../addresses";
import { useApi } from "../api/context";
import { foldSection, useFoldedSections } from "../foldedSections";
import { useListAddress } from "../screens/practice/place";
import { useJumpBox } from "./JumpBox";
import { Mark } from "./Mark";
import { useSubjects } from "./subjects";
import { UpdateCard } from "./UpdateCard";
import { type DueCount, useDueCount } from "./useDueCount";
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
  section,
  badge,
  active,
  onClick,
}: {
  to: To;
  icon: ReactNode;
  name: string;
  /** The section it is in, which its tooltip says: the rail has two Learn. */
  section?: string;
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
  const title = section ? `${name} · ${section}` : name;
  // NavLink decides `aria-current` from its own address alone.
  return active === undefined ? (
    <NavLink to={to} className="mc-side-item" title={title}>
      {inside}
    </NavLink>
  ) : (
    <Link
      to={to}
      className="mc-side-item"
      title={title}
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

/** System design's Learn is lit on its screen and on every lesson and part of one. */
const onSdLearn = (pathname: string) =>
  pathname === SD_LEARN || pathname.startsWith(`${SD_LEARN}/`);

const onCards = (pathname: string) => pathname === CARDS || pathname.startsWith(`${CARDS}/`);

/**
 * What is due in a section, said on its label while it is folded: Algorithms' problems ("3 due"),
 * and the decks with cards due of a subject with cards ("2 decks due").
 */
function dueIn(subject: SubjectId, due: DueCount): string | null {
  const decks = due.decks[subject] ?? 0;
  if (subject !== ALGORITHMS)
    return decks > 0 ? `${decks} ${decks === 1 ? "deck" : "decks"} due` : null;
  const all = due.problems + decks;
  return all > 0 ? `${all} due` : null;
}

/**
 * A subject's section: its label, which folds it, over its places. Folded, only the label stays,
 * with what is due. In the rail the label is a short line between the icons.
 */
function Section({
  name,
  folded,
  due,
  onToggle,
  children,
}: {
  name: string;
  folded: boolean;
  due: string | null;
  onToggle: () => void;
  children: ReactNode;
}) {
  const places = useId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of places, not a form's fieldset.
    <div className="mc-side-section" role="group" aria-label={name}>
      <button
        type="button"
        className="mc-side-label"
        aria-expanded={!folded}
        aria-controls={folded ? undefined : places}
        title={folded && due ? `${name}, ${due}` : name}
        onClick={onToggle}
      >
        <span className="mc-side-label-name">{name}</span>
        {folded && due && <span className="mc-side-label-due">{due}</span>}
        <ChevronDown className="mc-side-chevron" aria-hidden="true" />
      </button>
      {!folded && (
        <div className="mc-side-places" id={places}>
          {children}
        </div>
      )}
    </div>
  );
}

export function Sidebar() {
  const api = useApi();
  const jump = useJumpBox();
  const { pathname } = useLocation();
  const list = useListAddress(api);
  const onList = pathname === PROBLEMS;
  const due = useDueCount(api, pathname);
  const badge = due.rows;
  const subjects = useSubjects();
  const folded = useFoldedSections(api) ?? [];
  const sections = subjects.length > 1 ? subjects : null;
  const problems = (section?: string) => (
    <Item
      to={list}
      icon={<List aria-hidden="true" />}
      name="Problems"
      section={section}
      active={onList}
      // Already there: nothing to open, and the list keeps its scroll and its focus.
      onClick={onList ? (event) => event.preventDefault() : undefined}
    />
  );
  const learn = (section?: string) => (
    <Item
      to={LEARN}
      icon={<BookOpen aria-hidden="true" />}
      name="Learn"
      section={section}
      active={onLearn(pathname)}
    />
  );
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
        {!sections && problems()}
        {!sections && learn()}
      </div>
      {sections?.map((subject) => {
        const { id, name } = subject;
        return (
          <Section
            key={id}
            name={name}
            folded={folded.includes(id)}
            due={dueIn(id, due)}
            onToggle={() => void foldSection(api, id, !folded.includes(id)).catch(() => {})}
          >
            {id === ALGORITHMS && problems(name)}
            {id === ALGORITHMS && learn(name)}
            {id === SYSTEM_DESIGN && (
              <>
                <Item
                  to={CARDS}
                  icon={<Layers aria-hidden="true" />}
                  name="Cards & quizzes"
                  section={name}
                  active={onCards(pathname)}
                />
                <Item
                  to={SD_LEARN}
                  icon={<BookOpen aria-hidden="true" />}
                  name="Learn"
                  section={name}
                  active={onSdLearn(pathname)}
                />
              </>
            )}
          </Section>
        );
      })}
      <div className="mc-side-foot">
        <UpdateCard />
        <Item to={SETTINGS} icon={<SlidersHorizontal aria-hidden="true" />} name="Settings" />
      </div>
    </nav>
  );
}
