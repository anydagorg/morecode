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

export function EmptyState({
  title,
  icon: Icon = Inbox,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <div className="mc-state">
      <Icon aria-hidden="true" />
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  error,
  onRetry,
}: {
  title?: string;
  error: Error;
  onRetry?: () => void;
}) {
  return (
    <div className="mc-state mc-state-error" role="alert">
      <CircleAlert aria-hidden="true" />
      <h1>{title}</h1>
      <p>{error.message}</p>
      {onRetry && (
        <button type="button" className="mc-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
