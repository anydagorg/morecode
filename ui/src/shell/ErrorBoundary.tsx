import { Component, type ReactNode } from "react";
import { ErrorState } from "./states";

interface Props {
  /** A new value clears the error: the route, so that navigating away recovers. */
  readonly resetKey?: string;
  /** What to show instead of the error screen, for a part of a screen. */
  readonly fallback?: (error: Error) => ReactNode;
  readonly children: ReactNode;
}

interface State {
  readonly error: Error | null;
  readonly resetKey: string | undefined;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: Props, state: State): State | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  override render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.state.error);
    return <ErrorState error={this.state.error} onRetry={() => this.setState({ error: null })} />;
  }
}
