/*
 * `#/quiz/<slug>`: a quiz (S8, S10; docs/design/mvp.md, "System design"), full screen under the
 * problem's bar. One question at a time with its choices (keys A to D); **Check** (Enter) marks the
 * right choice at once, says why and links to the lesson part, **Next question →** goes on. The
 * last answer scores the attempt, which the server keeps (`POST …/attempts`): the score, the best
 * score and whether it passed (80 %), and Try again.
 */
import { Check, FileQuestion, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import type { SubjectId } from "../addresses";
import { ApiError, type Schemas, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { EmptyState, ErrorState, Loading } from "../shell/states";
import { useLoad } from "../shell/useLoad";
import { lessonOf, type Path, readPath } from "./learn/path";
import { useSessionBar } from "./session/back";
import { FRESH, type KeptQuiz, keepQuiz, keptQuiz } from "./session/keptQuiz";
import { Frame, Key, Progress, useScreenKeys } from "./session/parts";
import { SessionBar } from "./session/SessionBar";
import { wikiPath } from "./wiki/links";
import { Markdown } from "./workspace/Markdown";
import type { ProblemBack } from "./workspace/setNavigation";

type Quiz = Schemas["Quiz"];
type Result = Schemas["QuizResult"];

/** A lesson part a question links to: `cache-invalidation` or `cache-invalidation#write-through`. */
export function partLink(
  path: Path | null,
  subject: SubjectId,
  part: string,
): { to: { pathname: string; hash: string }; title: string } {
  const at = part.indexOf("#");
  const slug = at < 0 ? part : part.slice(0, at);
  const hash = at < 0 ? "" : part.slice(at);
  const topic = path?.topics.find((one) => one.lesson.parts.some((page) => page.slug === slug));
  const page = topic?.lesson.parts.find((one) => one.slug === slug);
  // The overview is the lesson's own address, and says the topic's name.
  const title = page ? (page.overview ? (topic?.name ?? page.title) : page.title) : slug;
  const found = path ? lessonOf(path.topics, slug, subject) : null;
  return { to: { pathname: found?.address ?? wikiPath(slug), hash }, title };
}

/** The score that passes, as "8 of 10". */
const passLine = (quiz: Pick<Quiz, "question_count" | "pass_percent">) =>
  Math.ceil((quiz.question_count * quiz.pass_percent) / 100);

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function QuizScreen() {
  const { slug } = useParams();
  const back = useSessionBar();
  if (!slug) return <EmptyState icon={FileQuestion} title="No such quiz" />;
  return <Loaded slug={slug} back={back} />;
}

function Loaded({ slug, back }: { slug: string; back: ProblemBack | null }) {
  const api = useApi();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const quiz = unwrap(
        await api.client.GET("/api/quizzes/{slug}", { params: { path: { slug } }, signal }),
      );
      // The links of the answers: a path that cannot be read leaves them to the wiki's address.
      const path = await readPath(api, signal, quiz.subject).catch(() => null);
      return { quiz, path };
    },
    [api, slug],
  );
  const result = useLoad(load);
  if (result.status === "loading") return <Loading label="Opening the quiz…" />;
  if (result.status === "error") {
    const { error } = result;
    return (
      <ErrorState
        title={
          error instanceof ApiError && error.status === 404
            ? "No such quiz"
            : "The quiz did not open"
        }
        error={error}
        onRetry={result.reload}
      />
    );
  }
  return <Taking key={slug} quiz={result.data.quiz} path={result.data.path} back={back} />;
}

function Taking({ quiz, path, back }: { quiz: Quiz; path: Path | null; back: ProblemBack | null }) {
  const api = useApi();
  const [state, setState] = useState<KeptQuiz>(() =>
    keptQuiz(api, quiz.slug, quiz.questions.length),
  );
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const total = quiz.questions.length;
  const { index, picked, checked, given, rights } = state;
  const question = quiz.questions[index];
  const last = index === total - 1;

  // In a short window the answer and its why push the button below the fold: bring it into view.
  const foot = useRef<HTMLDivElement>(null);
  const checkedNow = checked !== null;
  useEffect(() => {
    if (checkedNow) foot.current?.scrollIntoView?.({ block: "nearest" });
  }, [checkedNow]);

  // Kept while it is under way, for a trip to a lesson part and back.
  useEffect(() => keepQuiz(api, quiz.slug, result ? null : state), [api, quiz.slug, state, result]);

  const pick = useCallback(
    (choice: number) => {
      if (checked || busy || result) return false;
      setState((before) => ({ ...before, picked: choice }));
      return true;
    },
    [checked, busy, result],
  );

  const check = useCallback(() => {
    if (!question || picked === null || checked || busy) return false;
    setBusy(true);
    setError(null);
    api.client
      .POST("/api/quizzes/{slug}/check", {
        params: { path: { slug: quiz.slug } },
        body: { number: question.number, choice: picked },
      })
      .then(unwrap)
      .then(
        (one) => {
          setState((before) => ({ ...before, checked: one }));
          setBusy(false);
        },
        (failure: unknown) => {
          setError(asError(failure));
          setBusy(false);
        },
      );
    return true;
  }, [api, quiz.slug, question, picked, checked, busy]);

  const next = useCallback(() => {
    if (!checked || picked === null || busy) return false;
    const choices = [...given, picked];
    const right = [...rights, checked.right];
    if (!last) {
      setState({ index: index + 1, picked: null, checked: null, given: choices, rights: right });
      return true;
    }
    setBusy(true);
    setError(null);
    api.client
      .POST("/api/quizzes/{slug}/attempts", {
        params: { path: { slug: quiz.slug } },
        body: { answers: choices },
      })
      .then(unwrap)
      .then(
        (scored) => {
          setResult(scored);
          setBusy(false);
        },
        (failure: unknown) => {
          setError(asError(failure));
          setBusy(false);
        },
      );
    return true;
  }, [api, quiz.slug, checked, picked, busy, given, rights, last, index]);

  const again = useCallback(() => {
    setResult(null);
    setError(null);
    setState(FRESH);
  }, []);

  const keys = useMemo(() => {
    const letters = Object.fromEntries(
      (question?.choices ?? []).map((_, at) => [(LETTERS[at] ?? "").toLowerCase(), () => pick(at)]),
    );
    return {
      ...letters,
      Enter: () => (result ? false : checked ? next() : check()),
    };
  }, [question, pick, check, next, checked, result]);
  useScreenKeys(keys);

  const rightSoFar = rights.filter(Boolean).length + (checked?.right ? 1 : 0);
  const count = result
    ? `Finished · ${result.attempt.score} of ${result.attempt.questions} right`
    : `Question ${index + 1} of ${total} · ${rightSoFar} right so far`;
  const bar = (
    <SessionBar
      title={`Quiz: ${quiz.title}`}
      subject={quiz.subject}
      topic={quiz.topic}
      count={count}
    />
  );

  if (result) {
    return (
      <>
        {bar}
        <Score quiz={quiz} result={result} path={path} back={back} again={again} />
      </>
    );
  }
  if (!question) return <EmptyState title="This quiz has no questions" />;
  const link = checked?.part ? partLink(path, quiz.subject, checked.part) : null;
  return (
    <>
      {bar}
      <Frame>
        <Progress at={index + 1} of={total} label="Questions in this quiz" />
        <section className="mc-card" aria-label={`Question ${question.number}`}>
          <p className="mc-card-part">Question {question.number}</p>
          <div className="mc-card-question">
            <Markdown text={question.question} />
          </div>
          <div className="mc-choices" role="radiogroup" aria-label="Choices">
            {question.choices.map((text, at) => {
              const right = checked !== null && at === checked.answer;
              const wrong = checked !== null && at === checked.choice && !checked.right;
              const mark = right ? " mc-choice-right" : wrong ? " mc-choice-wrong" : "";
              return (
                <label
                  // biome-ignore lint/suspicious/noArrayIndexKey: the choices have no id; their order is fixed.
                  key={at}
                  className={`mc-choice${picked === at ? " mc-choice-picked" : ""}${mark}`}
                >
                  <input
                    type="radio"
                    name="choice"
                    className="mc-sr-only"
                    checked={picked === at}
                    disabled={checked !== null}
                    onChange={() => pick(at)}
                  />
                  <span className="mc-choice-letter" aria-hidden="true">
                    {LETTERS[at]}
                  </span>
                  <span className="mc-choice-text">
                    <Markdown text={text} />
                  </span>
                  {right && <span className="mc-sr-only">The right choice</span>}
                  {wrong && <span className="mc-sr-only">Your choice, which is wrong</span>}
                </label>
              );
            })}
          </div>
          <div aria-live="polite">
            {checked && (
              <div className="mc-quiz-why">
                <p className={checked.right ? "mc-quiz-right" : "mc-quiz-wrong"}>
                  {checked.right ? "Right." : "Not quite."}
                </p>
                <Markdown text={checked.why} />
                {link && (
                  <Link className="mc-quiz-reread" to={link.to}>
                    Reread {link.title}
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>
        {error && (
          <p className="mc-session-error" role="alert">
            {error.message}
          </p>
        )}
        <div className="mc-quiz-foot" ref={foot}>
          <p className="mc-session-hint">
            {checked ? (
              <>
                <Key>Enter</Key> {last ? "scores the quiz" : "goes on"}
              </>
            ) : (
              <>
                <Key>{`A–${LETTERS[question.choices.length - 1] ?? "D"}`}</Key> choose ·{" "}
                <Key>Enter</Key> checks
              </>
            )}
          </p>
          {checked ? (
            <button
              type="button"
              className="mc-button mc-button-primary"
              disabled={busy}
              onClick={next}
            >
              {last ? "See the score" : "Next question"} →
            </button>
          ) : (
            <button
              type="button"
              className="mc-button mc-button-primary"
              disabled={picked === null || busy}
              onClick={check}
            >
              Check
            </button>
          )}
        </div>
      </Frame>
    </>
  );
}

const asError = (failure: unknown) =>
  failure instanceof Error ? failure : new Error(String(failure));

/** The end: the score, the best score, passed or not, what was missed, Try again. */
function Score({
  quiz,
  result,
  path,
  back,
  again,
}: {
  quiz: Quiz;
  result: Result;
  path: Path | null;
  back: ProblemBack | null;
  again: () => void;
}) {
  const { attempt } = result;
  const best = result.quiz.best;
  const missed = result.results.filter((one) => !one.right);
  const retry = (
    <button
      type="button"
      className={attempt.passed ? "mc-button" : "mc-button mc-button-primary"}
      onClick={again}
    >
      Try again
    </button>
  );
  return (
    <Frame>
      <section className="mc-card mc-summary" aria-labelledby="mc-score-title">
        <p className="mc-card-part">{quiz.title}</p>
        <h1 id="mc-score-title" className="mc-summary-title">
          {attempt.passed ? "Passed" : "Not passed yet"}
        </h1>
        <dl className="mc-summary-numbers">
          <div>
            <dt>Score</dt>
            <dd>
              {attempt.score} of {attempt.questions}
            </dd>
          </div>
          <div>
            <dt>Best</dt>
            <dd>{best ? `${best.score} of ${best.questions}` : "None"}</dd>
          </div>
          <div>
            <dt>To pass</dt>
            <dd>
              {passLine(quiz)} of {quiz.question_count}
            </dd>
          </div>
        </dl>
        <p className="mc-summary-note">
          {result.new_best ? "A new best score. " : ""}
          {attempt.passed
            ? `${quiz.pass_percent} % right passes, and this did.`
            : `${quiz.pass_percent} % right passes: ${passLine(quiz)} of ${quiz.question_count}.`}
        </p>
        {missed.length > 0 && (
          <div className="mc-missed">
            <h2 className="mc-missed-title">What you missed</h2>
            <ol className="mc-missed-list">
              {missed.map((one) => {
                const asked = quiz.questions[one.number - 1];
                const link = one.part ? partLink(path, quiz.subject, one.part) : null;
                return (
                  <li key={one.number} value={one.number}>
                    <span className="mc-missed-question">
                      <X aria-hidden="true" />{" "}
                      {asked ? firstLine(asked.question) : `Question ${one.number}`}
                    </span>
                    {asked && (
                      <span className="mc-missed-answer">
                        <Check aria-hidden="true" /> {firstLine(asked.choices[one.answer] ?? "")}
                      </span>
                    )}
                    {link && (
                      <Link className="mc-quiz-reread" to={link.to}>
                        Reread {link.title}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </section>
      <div className="mc-session-actions">
        {attempt.passed ? (
          <>
            {back && (
              <Link className="mc-button mc-button-primary" to={back.to} title={back.title}>
                Back to {back.name}
                {back.kind ? ` · ${back.kind}` : ""}
              </Link>
            )}
            {retry}
          </>
        ) : (
          <>
            {retry}
            {back && (
              <Link className="mc-button" to={back.to} title={back.title}>
                Back to {back.name}
                {back.kind ? ` · ${back.kind}` : ""}
              </Link>
            )}
          </>
        )}
      </div>
    </Frame>
  );
}

/** A question or choice in Markdown, as plain text on a line of the list of what was missed. */
const firstLine = (markdown: string) => markdown.split("\n")[0]?.replace(/[*_`]/g, "") ?? "";
