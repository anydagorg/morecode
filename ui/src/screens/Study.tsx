/*
 * `#/study/<subject>/<topic>`: a card session (S7, S10; docs/design/mvp.md, "System design"), full
 * screen under the problem's bar. The question, **Show answer** (Space), the answer, then **I got
 * it wrong** and **I got it right** (keys 1 and 2). The server decides every step: which card is
 * next (a wrong one comes back before the end) and when the session is over; this draws what it
 * says. `?all=1` studies every card of the deck, not only the due ones; `?part=<slug>` only the
 * cards of one lesson part (P5), whose name the bar says as a third pill.
 *
 * `#/study/<subject>` is the section's own review (S9, "Study the N due"): one session of every due
 * card of the subject, across its decks. Its bar has the subject's pill and no topic's, and each card
 * says its topic with its part.
 */
import { Check, FileQuestion, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { ALGORITHMS, type SubjectId, SYSTEM_DESIGN, studyAddress } from "../addresses";
import { type Api, ApiError, type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { dayLabel } from "../reviews";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { lessonOf, usePath } from "./learn/path";
import { useSessionBar } from "./session/back";
import { Frame, Key, Progress, useScreenKeys } from "./session/parts";
import { SessionBar, SUBJECT_NAMES } from "./session/SessionBar";
import { WikiAddressProvider } from "./wiki/WikiLink";
import { Markdown } from "./workspace/Markdown";
import type { ProblemBack } from "./workspace/setNavigation";

type Session = Schemas["CardSession"];
type Card = Schemas["Card"];

const SUBJECTS: readonly SubjectId[] = [ALGORITHMS, SYSTEM_DESIGN];

/** Sessions being started, so that a screen drawn twice (a dev build does) starts one. */
const starting = new Map<string, Promise<Session>>();

/** The session an address was left at, kept by the tab so that a reload carries on with it. */
const keptKey = (place: string) => `morecode.study.${place}`;

function kept(place: string): number | null {
  try {
    const id = Number(sessionStorage.getItem(keptKey(place)));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

function keep(place: string, id: number) {
  try {
    sessionStorage.setItem(keptKey(place), String(id));
  } catch {
    // Without storage a reload starts a session again.
  }
}

/**
 * The session this address was left at, if it is not over, or a new one: a deck's due cards, or
 * every card; of one lesson part with `part`; with no topic, every due card of the subject.
 */
async function open(
  api: Api,
  at: {
    subject: SubjectId;
    topic: string | undefined;
    part: string | undefined;
    all: boolean;
    place: string;
  },
  signal: AbortSignal,
): Promise<Session> {
  const id = kept(at.place);
  if (id !== null) {
    const found = await api.client
      .GET("/api/card-sessions/{id}", { params: { path: { id } }, signal })
      .then((result) => (result.response.ok ? result.data : undefined))
      .catch(() => undefined);
    // A session that is over is not carried on: the same address typed again studies again.
    const here =
      found?.subject === at.subject &&
      (at.topic === undefined
        ? found.deck === null
        : found.deck?.topic === at.topic && (found.part?.slug ?? null) === (at.part ?? null));
    if (found && here && !found.over) return found;
  }
  let pending = starting.get(at.place);
  if (!pending) {
    const started =
      at.topic === undefined
        ? api.client.POST("/api/card-sessions", { body: { subject: at.subject } })
        : api.client.POST("/api/decks/{subject}/{topic}/sessions", {
            params: { path: { subject: at.subject, topic: at.topic } },
            body: { every_card: at.all, part: at.part ?? null },
          });
    pending = started
      .then(unwrap)
      .then((session) => {
        keep(at.place, session.id);
        return session;
      })
      .finally(() => starting.delete(at.place));
    starting.set(at.place, pending);
  }
  return pending;
}

/** What a right answer today gives the card, as the button says it. */
function ifRight(card: Card): string {
  const { if_right: then } = card;
  if (then.kind === "mastered") return "mastered";
  return then.days === 1 ? "back tomorrow" : `back in ${then.days} days`;
}

export function Study() {
  const { subject, topic } = useParams();
  const back = useSessionBar();
  const known = SUBJECTS.find((one) => one === subject);
  if (!known) {
    return <EmptyState icon={FileQuestion} title="No such deck" />;
  }
  return <StudyDeck subject={known} topic={topic} back={back} />;
}

function StudyDeck({
  subject,
  topic,
  back,
}: {
  subject: SubjectId;
  /** None for the section's session: every due card of the subject. */
  topic: string | undefined;
  back: ProblemBack | null;
}) {
  const api = useApi();
  const { key, pathname, search } = useLocation();
  const asked = new URLSearchParams(search);
  const all = asked.get("all") === "1";
  const part = asked.get("part") ?? undefined;
  const place = `${key}|${pathname}${search}`;
  const load = useCallback(
    (signal: AbortSignal) => open(api, { subject, topic, part, all, place }, signal),
    [api, subject, topic, part, all, place],
  );
  const result = useLoad(load);
  if (result.status === "loading") return <Loading label="Opening the cards…" />;
  if (result.status === "error") {
    const error = result.error;
    // A deck with nothing due is not a fault: it offers the cards anyway. The section has nothing
    // to offer but the way back.
    if (error instanceof ApiError && error.code === "nothing_due") {
      return (
        <Frame>
          <EmptyState title="No card is due here">
            <p>
              Every card of{" "}
              {topic === undefined ? SUBJECT_NAMES[subject] : part ? "this part" : "this deck"} has
              its day still to come.
            </p>
            <div className="mc-session-actions">
              {topic !== undefined && (
                <Link
                  className="mc-button mc-button-primary"
                  to={studyAddress(subject, topic, { all: true, part })}
                >
                  Study every card
                </Link>
              )}
              {back && (
                <Link className="mc-button" to={back.to}>
                  Back to {back.name}
                </Link>
              )}
            </div>
          </EmptyState>
        </Frame>
      );
    }
    return <ErrorState title="The cards did not open" error={error} onRetry={result.reload} />;
  }
  return <Deck key={result.data.id} start={result.data} back={back} />;
}

function Deck({ start, back }: { start: Session; back: ProblemBack | null }) {
  const api = useApi();
  const navigate = useNavigate();
  const [session, setSession] = useState(start);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const face = useRef<HTMLElement>(null);
  const { deck, subject } = session;

  const cards = useMemo(() => new Map(session.cards.map((card) => [card.id, card])), [session]);
  const current = session.next === null ? undefined : cards.get(session.next);
  const total = session.cards.length;
  const position = Math.min(session.right + 1, total);

  // The learning path, so that a `wiki:` link in a card goes to its lesson.
  const path = usePath(subject);
  const address = useCallback(
    (page: string) =>
      path.status === "ready" ? (lessonOf(path.data.topics, page, subject)?.address ?? null) : null,
    [path, subject],
  );

  // The focus is on the card, not on a button: a second Space must never answer for the reader.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each card, and its answer, asks for it.
  useEffect(() => face.current?.focus({ preventScroll: true }), [current?.id, shown]);

  // In a short window the buttons come in below the fold: bring them into view.
  const grade = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shown) grade.current?.scrollIntoView?.({ block: "nearest" });
  }, [shown]);

  const reveal = useCallback(() => {
    if (!current || shown) return false;
    setShown(true);
    return true;
  }, [current, shown]);

  const answer = useCallback(
    (right: boolean) => {
      if (!current || !shown || busy) return false;
      setBusy(true);
      setError(null);
      api.client
        .POST("/api/card-sessions/{id}/answers", {
          params: { path: { id: session.id } },
          body: { card: current.id, right },
        })
        .then(unwrap)
        .then(
          (answered) => {
            setSession(answered.session);
            setShown(false);
            setBusy(false);
          },
          (failure: unknown) => {
            setError(failure instanceof Error ? failure : new Error(String(failure)));
            setBusy(false);
          },
        );
      return true;
    },
    [api, current, shown, busy, session.id],
  );

  const keys = useMemo(
    () => ({
      " ": reveal,
      "1": () => answer(false),
      "2": () => answer(true),
    }),
    [reveal, answer],
  );
  useScreenKeys(keys);

  const over = session.over || !current;
  const count = over
    ? "Session complete"
    : `Card ${position} of ${total}${session.due > 0 ? ` · ${session.due} due` : ""}${
        // The right ones are in the card's number already; the wrong ones come back.
        session.wrong > 0 ? ` · ${session.wrong} wrong so far` : ""
      }`;
  // A part's session names its part as a third pill after the topic's (P5).
  const partPill = session.part?.title ?? session.part?.slug;
  const bar = (
    <SessionBar
      title="Flashcards"
      subject={subject}
      topic={deck?.name}
      part={partPill}
      count={count}
    />
  );

  if (over) {
    return (
      <>
        {bar}
        <Summary
          session={session}
          back={back}
          again={
            deck
              ? () =>
                  navigate(
                    studyAddress(subject, deck.topic, { all: true, part: session.part?.slug }),
                  )
              : null
          }
        />
      </>
    );
  }
  return (
    <>
      {bar}
      <Frame>
        <Progress at={position} of={total} label="Cards in this session" />
        <WikiAddressProvider address={address}>
          <section
            className="mc-card"
            ref={face}
            tabIndex={-1}
            aria-label={`Card ${position} of ${total}`}
          >
            <p className="mc-card-part">{partOf(current, deck === null)}</p>
            <div className="mc-card-question">
              <Markdown text={current.question} />
            </div>
            <div aria-live="polite">
              {shown ? (
                <div className="mc-card-answer">
                  <Markdown text={current.answer} />
                </div>
              ) : (
                <button type="button" className="mc-button mc-button-primary" onClick={reveal}>
                  Show answer <Key>Space</Key>
                </button>
              )}
            </div>
          </section>
        </WikiAddressProvider>
        {shown && (
          <div className="mc-card-grade" ref={grade}>
            <button
              type="button"
              className="mc-card-wrong"
              disabled={busy}
              onClick={() => answer(false)}
            >
              <span className="mc-card-grade-name">
                <X aria-hidden="true" /> I got it wrong
              </span>
              <span className="mc-card-grade-then">again before you finish</span>
            </button>
            <button
              type="button"
              className="mc-card-right"
              disabled={busy}
              onClick={() => answer(true)}
            >
              <span className="mc-card-grade-name">
                <Check aria-hidden="true" /> I got it right
              </span>
              <span className="mc-card-grade-then">{ifRight(current)}</span>
            </button>
          </div>
        )}
        {error && (
          <p className="mc-session-error" role="alert">
            {error.message}
          </p>
        )}
        <p className="mc-session-hint">
          {shown ? (
            <>
              <Key>1</Key> wrong · <Key>2</Key> right
            </>
          ) : (
            <>
              <Key>Space</Key> shows the answer
            </>
          )}
        </p>
      </Frame>
    </>
  );
}

/**
 * Where a card comes from, over its question: its part, or its topic when it names none. In the
 * section's session, where cards of every deck come one after another, its topic and its part.
 */
function partOf(card: Card, section: boolean): string {
  const part = card.part?.title;
  if (!section) return part ?? card.topic_name;
  return part && part !== card.topic_name ? `${card.topic_name} · ${part}` : card.topic_name;
}

/**
 * The end: how many were right and wrong, when the next card is due, and the way back; `again`
 * studies every card of the deck once more (a section's session has none).
 */
function Summary({
  session,
  back,
  again,
}: {
  session: Session;
  back: ProblemBack | null;
  again: (() => void) | null;
}) {
  const name = session.deck?.name ?? SUBJECT_NAMES[session.subject];
  const coming = session.cards
    .filter((card) => card.state === "coming" && card.days !== null && card.day !== null)
    .sort((a, b) => (a.days ?? 0) - (b.days ?? 0))[0];
  const next =
    coming?.days != null && coming.day != null ? dayLabel(coming.days, coming.day) : null;
  return (
    <Frame>
      <section className="mc-card mc-summary" aria-labelledby="mc-summary-title">
        <p className="mc-card-part">{name}</p>
        <h1 id="mc-summary-title" className="mc-summary-title">
          Session complete
        </h1>
        <dl className="mc-summary-numbers">
          <div>
            <dt>Right</dt>
            <dd>{session.right}</dd>
          </div>
          <div>
            <dt>Wrong answers</dt>
            <dd>{session.wrong}</dd>
          </div>
          <div>
            <dt>Next due</dt>
            <dd>{next ?? "None"}</dd>
          </div>
        </dl>
        <p className="mc-summary-note">
          {session.wrong > 0
            ? "Each card you got wrong came back, and you got it right."
            : "Every card was right the first time."}{" "}
          {coming ? "Right answers come back on day 1, 3, 7 and 30." : ""}
        </p>
      </section>
      <div className="mc-session-actions">
        {back && (
          <Link className="mc-button mc-button-primary" to={back.to} title={back.title}>
            Back to {back.name}
            {back.kind ? ` · ${back.kind}` : ""}
          </Link>
        )}
        {again && (
          <button type="button" className="mc-button" onClick={again}>
            Study every card again
          </button>
        )}
      </div>
    </Frame>
  );
}
