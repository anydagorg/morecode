/*
 * `#/cards`: Cards & quizzes, System design's counterpart of Problems and the second tab of its page
 * (S9, C4, C9; `SubjectPage.tsx` has the title and the tabs; docs/design/mvp.md, "System design"): one list (`cards/CardsList.tsx`), a row per topic that folds
 * open into its lesson parts, each with its cards and its quiz. **Study the N due**, the subject's
 * own review, is one session of every due card. `#/cards?topic=<slug>` opens the list at a topic. A
 * row opens a full-screen session or quiz (#459), which names its back after where it was opened from.
 */
import { Layers } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { type SubjectId, SYSTEM_DESIGN, studyDueAddress } from "../addresses";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useSubjectName } from "../shell/subjects";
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

function Section({ subject, data }: { subject: SubjectId; data: CardsData }) {
  const [search] = useSearchParams();
  const { due } = data.totals;
  return (
    <>
      <div className="mc-cards-head">
        <Totals totals={data.totals} />
        {due > 0 && (
          <Link
            className="mc-button mc-button-primary mc-cards-study"
            to={openedFrom(studyDueAddress(subject), { from: "cards" })}
          >
            Study the {due} due
          </Link>
        )}
      </div>
      <CardsList subject={subject} rows={data.rows} at={search.get("topic")} />
    </>
  );
}

export function Cards({ subject = SYSTEM_DESIGN }: { subject?: SubjectId }) {
  const result = useCards(subject);
  const name = useSubjectName(subject);
  if (result.status === "loading") return <Loading label="Reading the decks and quizzes…" />;
  if (result.status === "error") {
    return (
      <ErrorState
        title="Could not read the decks and quizzes"
        heading="h2"
        error={result.error}
        onRetry={result.reload}
      />
    );
  }
  if (!result.data.path) {
    return (
      <EmptyState icon={Layers} title="No cards or quizzes yet" heading="h2">
        <p>No {name} pack has a learning path to show.</p>
      </EmptyState>
    );
  }
  return <Section subject={subject} data={result.data} />;
}
