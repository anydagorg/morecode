/*
 * `#/cards`: Cards & quizzes, System design's counterpart of Problems (S3, S9, C4;
 * docs/design/mvp.md, "System design"): one list (`cards/CardsList.tsx`), a row per topic that folds
 * open into its lesson parts, each with its cards and its quiz. **Study the N due**, the section's
 * own review, is one session of every due card. `#/cards?topic=<slug>` opens the list at a topic. A
 * row opens a full-screen session or quiz (#459), which names its back after where it was opened from.
 */
import { Layers } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { CARDS, SYSTEM_DESIGN, studyDueAddress } from "../addresses";
import { SectionLabel } from "../components/SectionLabel";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { CardsList } from "./cards/CardsList";
import { plural } from "./cards/cards";
import { openedFrom } from "./cards/origin";
import { type CardsData, useCards } from "./cards/useCards";
import "./learn/learn.css";
import "./cards/cards.css";

/** "12 of 50 cards known · 2 of 10 quizzes passed", and what there is of it. */
function Totals({ totals }: { totals: CardsData["totals"] }) {
  const { cards, known, quizzes, passed } = totals;
  return (
    <p className="mc-learn-lede mc-cards-line">
      {cards > 0 && (
        <span>
          <b>{known}</b> of {plural(cards, "card")} known
        </span>
      )}
      {cards > 0 && quizzes > 0 && " · "}
      {quizzes > 0 && (
        <span>
          <b>{passed}</b> of {plural(quizzes, "quiz", "quizzes")} passed
        </span>
      )}
    </p>
  );
}

function Section({ data }: { data: CardsData }) {
  const [search] = useSearchParams();
  const { due } = data.totals;
  return (
    <>
      <header className="mc-cards-head">
        <div>
          <SectionLabel subject={SYSTEM_DESIGN} />
          <h1 className="mc-page-title">Cards &amp; quizzes</h1>
        </div>
        {due > 0 && (
          <Link
            className="mc-button mc-button-primary mc-cards-study"
            to={openedFrom(studyDueAddress(SYSTEM_DESIGN), { from: "cards" })}
          >
            Study the {due} due
          </Link>
        )}
      </header>
      <Totals totals={data.totals} />
      <CardsList subject={SYSTEM_DESIGN} rows={data.rows} at={search.get("topic")} />
    </>
  );
}

export function Cards() {
  const result = useCards(SYSTEM_DESIGN);
  return (
    <div className="mc-page mc-cards" data-place={CARDS}>
      <div className="mc-page-inner">
        {result.status === "loading" && (
          <>
            <h1 className="mc-sr-only">Cards &amp; quizzes</h1>
            <Loading label="Reading the decks and quizzes…" />
          </>
        )}
        {result.status === "error" && (
          <ErrorState
            title="Could not read the decks and quizzes"
            error={result.error}
            onRetry={result.reload}
          />
        )}
        {result.status === "ready" &&
          (result.data.path ? (
            <Section data={result.data} />
          ) : (
            <EmptyState icon={Layers} title="Cards & quizzes">
              <p>No system design pack has a learning path to show.</p>
            </EmptyState>
          ))}
      </div>
    </div>
  );
}
