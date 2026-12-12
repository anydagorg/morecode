/* The player of an animation as a state machine: which step shows, and whether it plays. */

/** How long a step stays while it plays, in milliseconds. */
export const STEP_MS = 1700;

export interface PlayerState {
  /** The step shown, from 0. */
  readonly at: number;
  readonly playing: boolean;
}

export type PlayerAction =
  | { type: "play" | "back" | "next" | "tick" }
  /** The slider's. */
  | { type: "go"; to: number };

export const START: PlayerState = { at: 0, playing: false };

/** `steps` is how many there are. Every way of moving but the clock's stops the playing. */
export function advance(state: PlayerState, action: PlayerAction, steps: number): PlayerState {
  const last = steps - 1;
  const forward = Math.min(last, state.at + 1);
  switch (action.type) {
    case "play":
      if (state.playing) return { at: state.at, playing: false };
      // Again: the first step shows for as long as any other.
      return state.at === last
        ? { at: 0, playing: true }
        : { at: forward, playing: forward < last };
    case "tick":
      return state.playing ? { at: forward, playing: forward < last } : state;
    case "back":
      return { at: Math.max(0, state.at - 1), playing: false };
    case "next":
      return { at: forward, playing: false };
    case "go":
      return { at: Math.max(0, Math.min(last, action.to)), playing: false };
  }
}
