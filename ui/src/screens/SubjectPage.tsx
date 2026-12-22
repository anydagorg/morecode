/*
 * A subject's page (C9; docs/design/mvp.md, "A subject's page"; docs/architecture/ui.md, "A subject's
 * page"): its title is the subject, and its places are tabs under it, each at the address it always
 * had. The screen of the place that is open is under the tabs, with no title of its own. It is a
 * layout route, so going from one tab to the other keeps the title, the tabs and the focus.
 */
import { FileQuestion } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { Link, Outlet, useLocation, useNavigate, useParams } from "react-router";
import type { SubjectId } from "../addresses";
import { useApi } from "../api/context";
import { type PlaceId, placeAt, placesOf, rememberTab, usePlaceAddress } from "../shell/places";
import { EmptyState } from "../shell/states";
import { useSubjectName, useSubjects } from "../shell/subjects";
import { useTabCount } from "./subject/useTabCount";
import "./review/review.css";
import "./subject/subject.css";

/**
 * The places as Review's tabs, but links: a click, Back and Ctrl K all lead to an address. By the
 * keyboard they are Review's too: one tab stop, and the arrows, Home and End open another.
 */
function Tabs({
  subject,
  name,
  open,
  id,
}: {
  subject: SubjectId;
  name: string;
  open: PlaceId;
  id: string;
}) {
  const navigate = useNavigate();
  const address = usePlaceAddress(useApi());
  const count = useTabCount(subject, open);
  const list = useRef<HTMLDivElement>(null);
  const places = placesOf(subject);

  const move = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const at = places.findIndex((place) => place.id === open);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: places.length - 1 }[
      event.key
    ];
    const next = to === undefined ? undefined : places[(to + places.length) % places.length];
    if (!next) return;
    event.preventDefault();
    if (next.id !== open) void navigate(address(next));
    list.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  return (
    <div className="mc-rv-tabs" role="tablist" aria-label={name} ref={list} onKeyDown={move}>
      {places.map((place) => {
        const selected = place.id === open;
        const said = count(place.id);
        return (
          <Link
            key={place.id}
            id={`${id}-${place.id}`}
            data-tab={place.id}
            to={address(place)}
            role="tab"
            aria-selected={selected}
            aria-controls={`${id}-panel`}
            tabIndex={selected ? 0 : -1}
            // Already there: nothing to open, and the screen keeps its scroll.
            onClick={selected ? (event) => event.preventDefault() : undefined}
          >
            {place.name}
            {said !== null && (
              <>
                {" "}
                <span className="mc-rv-count">{said}</span>
              </>
            )}
          </Link>
        );
      })}
    </div>
  );
}

export function SubjectPage({ subject }: { subject: SubjectId }) {
  const api = useApi();
  const { pathname } = useLocation();
  const name = useSubjectName(subject);
  const id = useId();
  const page = useRef<HTMLDivElement>(null);
  const open = (placeAt(subject, pathname) ?? placesOf(subject)[0]).id;

  // What the subject's row in the sidebar opens next time.
  useEffect(() => rememberTab(api, subject, open), [api, subject, open]);

  // Another tab is another screen: it starts at its top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `open` is what the scroll belongs to.
  useLayoutEffect(() => {
    if (page.current) page.current.scrollTop = 0;
  }, [open]);

  return (
    <div className="mc-page mc-subject" data-place={open} ref={page}>
      <div className="mc-page-inner">
        <header>
          <h1 className="mc-page-title">{name}</h1>
          <Tabs subject={subject} name={name} open={open} id={id} />
        </header>
        <div
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-${open}`}
          className="mc-subject-panel"
        >
          <Outlet />
        </div>
      </div>
    </div>
  );
}

/**
 * A screen of a subject that has no address of its own in `addresses.ts`: `/subjects/<id>/…` names it.
 * One the packs do not teach is no screen.
 */
export function NamedSubject({ children }: { children: (subject: SubjectId) => ReactNode }) {
  const { subject: id } = useParams();
  const subjects = useSubjects();
  const subject = subjects.find((one) => one.id === id)?.id;
  if (subject !== undefined) return children(subject);
  return subjects.length === 0 ? null : <EmptyState icon={FileQuestion} title="No such screen" />;
}
