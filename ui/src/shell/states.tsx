import { CircleAlert, Inbox, LoaderCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="mc-state" role="status">
      <LoaderCircle className="mc-spin" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

/** The title of a state: the screen's `h1`, or an `h2` under the title of a subject's page (C9). */
type Heading = "h1" | "h2";

export function EmptyState({
  title,
  heading: Title = "h1",
  icon: Icon = Inbox,
  children,
}: {
  title: string;
  heading?: Heading;
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <div className="mc-state">
      <Icon aria-hidden="true" />
      <Title>{title}</Title>
      {children}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  heading: Title = "h1",
  error,
  onRetry,
}: {
  title?: string;
  heading?: Heading;
  error: Error;
  onRetry?: () => void;
}) {
  return (
    <div className="mc-state mc-state-error" role="alert">
      <CircleAlert aria-hidden="true" />
      <Title>{title}</Title>
      <p>{error.message}</p>
      {onRetry && (
        <button type="button" className="mc-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
