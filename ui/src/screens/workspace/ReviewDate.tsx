import { ChevronDown, Repeat } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { type Api, unwrap } from "../../api/client";
import { useApi } from "../../api/context";
import {
  formatDay,
  joined,
  type Review,
  readReview,
  readReviews,
  struggleReason,
} from "../../reviews";
import "../problems/lists.css";
import "./review.css";

/** What Change offers, with what it sends (`PUT /api/reviews/{slug}`). */
const CHOICES = [
  { date: "1d", label: "Tomorrow" },
  { date: "3d", label: "In 3 days" },
  { date: "7d", label: "In 7 days" },
  { date: "21d", label: "In 21 days" },
  { date: "never", label: "Never" },
  { date: "auto", label: "The app's choice" },
] as const;

type Choice = (typeof CHOICES)[number]["date"];

/** The day `days` from today, as the server writes days. */
function dayIn(days: number, now = new Date()): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** What the line shows at once for a choice, before the server has answered. */
function guess(review: Review, choice: Choice, auto: Review | undefined): Review | undefined {
  if (choice === "auto") return auto;
  if (choice === "never")
    return { ...review, state: "never", day: null, days: null, by_hand: true };
  const days = Number.parseInt(choice, 10);
  return { ...review, state: "coming", day: dayIn(days), days, by_hand: true };
}

/** "Comes back in 21 days, on 4 January.", with why when it was a struggle. */
function Sentence({ review }: { review: Review }) {
  if (review.state === "finished") return <>Finished. It does not come back.</>;
  if (review.state === "never") return <>It does not come back: you chose never.</>;
  if (review.day === null || review.days === null) return null;
  const when: ReactNode =
    review.days <= 0 ? (
      <strong>today</strong>
    ) : review.days === 1 ? (
      <strong>tomorrow</strong>
    ) : (
      <>
        in <strong>{review.days} days</strong>
      </>
    );
  // Only what the rule decided: a date set by hand has no reason.
  const why =
    review.by_hand || review.struggles.length === 0
      ? ""
      : `: ${joined(review.struggles.map((struggle) => struggleReason(struggle, review)))}`;
  return (
    <>
      Comes back {when}, on {formatDay(review.day)}
      {why}.
    </>
  );
}

/** The menu of dates. Its keys are the ARIA menu's. */
function ChangeMenu({ onPick }: { onPick: (choice: Choice) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const first = useRef<"first" | "last">("first");

  const close = useCallback((restore: boolean) => {
    setOpen(false);
    if (restore) trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    // The console scrolls: bring the whole menu into its view, then focus an item where it is.
    menu.current?.scrollIntoView?.({ block: "nearest" });
    const items = menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    (first.current === "first" ? items?.[0] : items?.[items.length - 1])?.focus({
      preventScroll: true,
    });
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open, close]);

  const openWith = (at: "first" | "last") => {
    first.current = at;
    setOpen(true);
  };

  const onTriggerKey = (event: KeyboardEvent) => {
    if (open || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    openWith(event.key === "ArrowUp" ? "last" : "first");
  };

  const onMenuKey = (event: KeyboardEvent) => {
    const items = Array.from(
      menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = {
      ArrowDown: (at + 1) % items.length,
      ArrowUp: (at - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      items[to]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") {
      close(false);
    }
  };

  return (
    <div className="mc-review-change" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="mc-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Change when it comes back"
        onClick={() => (open ? close(false) : openWith("first"))}
        onKeyDown={onTriggerKey}
      >
        Change
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={menu}
          className="mc-review-menu"
          role="menu"
          aria-label="Comes back"
          onKeyDown={onMenuKey}
        >
          {CHOICES.map(({ date, label }) => (
            <button
              key={date}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="mc-set-option"
              onClick={() => {
                close(true);
                onPick(date);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** What comes after this one today: how many are left and the next, in order. */
interface Next {
  readonly left: number;
  readonly next: { readonly slug: string; readonly title: string } | null;
}

async function nextToday(api: Api, slug: string): Promise<Next> {
  const { today } = await readReviews(api);
  const left = today.filter((one) => one.problem.slug !== slug);
  const first = left[0]?.problem;
  return { left: left.length, next: first ? { slug: first.slug, title: first.title } : null };
}

/**
 * After an accepted Submit: when the problem comes back, with Change, and in a review, how many
 * more there are today and the next. `solve` is the accepted submission, which reads it all again.
 */
export function ReviewDate({
  slug,
  solve,
  inReview,
  onNavigate,
}: {
  slug: string;
  solve: number | null;
  /** It was a review: the next one of today takes the place of the set's Next. */
  inReview: boolean;
  onNavigate?: ((slug: string) => void) | undefined;
}) {
  const api = useApi();
  const [review, setReview] = useState<Review>();
  /** What the rule said after the solve, for "The app's choice" before the server answers. */
  const auto = useRef<Review>(undefined);
  const [next, setNext] = useState<Next>();
  const [error, setError] = useState<string>();
  /** Choices go out one after the other; only the last one's answer is shown. */
  const asked = useRef(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new solve reads it all again.
  useEffect(() => {
    let live = true;
    readReview(api, slug).then(
      (found) => {
        if (!live) return;
        setReview(found);
        if (!found.by_hand) auto.current = found;
      },
      () => {},
    );
    if (inReview) {
      nextToday(api, slug).then(
        (found) => live && setNext(found),
        () => {},
      );
    }
    return () => {
      live = false;
    };
  }, [api, slug, inReview, solve]);

  const pick = (choice: Choice) => {
    if (!review) return;
    const before = review;
    const mine = ++asked.current;
    setError(undefined);
    const shown = guess(review, choice, auto.current);
    if (shown) setReview(shown);
    api.client
      .PUT("/api/reviews/{slug}", { params: { path: { slug } }, body: { date: choice } })
      .then(unwrap)
      .then(
        (answer) => {
          if (mine !== asked.current) return;
          setReview(answer);
          if (!answer.by_hand) auto.current = answer;
        },
        (failure: unknown) => {
          if (mine !== asked.current) return;
          setReview(before);
          const why = failure instanceof Error ? failure.message : String(failure);
          setError(`Could not change the date: ${why}`);
        },
      );
  };

  return (
    <>
      {review && review.state !== "unsolved" && (
        <div className="mc-review-date">
          <Repeat className="lucide mc-review-icon" aria-hidden="true" />
          <p className="mc-review-date-text" role="status">
            <Sentence review={review} />
          </p>
          <ChangeMenu onPick={pick} />
        </div>
      )}
      {error && (
        <p className="mc-ws-error" role="alert">
          {error}
        </p>
      )}
      {inReview && next && (
        <div className="mc-run-set">
          <span>
            {next.left === 0 ? "No more reviews today." : `${next.left} more to review today`}
          </span>
          {next.next && (
            <button
              type="button"
              className="mc-button mc-ws-submit"
              onClick={() => onNavigate?.(next.next?.slug ?? "")}
            >
              Next: {next.next.title}
            </button>
          )}
        </div>
      )}
    </>
  );
}
