/*
 * The pill in the action's colours after a name (docs/architecture/ui.md, "Shared parts"): the
 * half-done problem's Open on Problems and the current topic's Continue on Learn (B14). One look,
 * one class, so the two never drift apart.
 */
import type { ReactNode } from "react";
import "./indicators.css";

export function ActionPill({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span className="mc-action-pill" title={title}>
      {children}
    </span>
  );
}
