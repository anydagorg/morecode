/*
 * `#/cards`: Cards & quizzes, System design's counterpart of Problems (S3, S9). Only its place is
 * here, in the sidebar and under its section's name; the page is a placeholder until the issues
 * that build flashcards and quizzes (#457, #458, #460) fill it.
 */
import { SYSTEM_DESIGN } from "../addresses";
import { SectionLabel } from "../components/SectionLabel";
import "./learn/learn.css";

export function Cards() {
  return (
    <div className="mc-page mc-cards">
      <div className="mc-page-inner">
        <div className="mc-learn-head">
          <div>
            <SectionLabel subject={SYSTEM_DESIGN} />
            <h1 className="mc-page-title">Cards &amp; quizzes</h1>
          </div>
          <p className="mc-learn-lede">
            Flashcards and quizzes for System design are not here yet.
          </p>
        </div>
      </div>
    </div>
  );
}
