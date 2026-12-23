/*
 * The animations of a page that play by themselves take turns: one moves at a time, the first in
 * view that has not played yet. One that somebody starts goes first, and stops the one that plays.
 */

/** Between the end of one and the start of the next, in milliseconds. */
export const PAUSE_MS = 500;

export interface Performer {
  start: () => void;
  pause: () => void;
}

interface Member extends Performer {
  seen: boolean;
  played: boolean;
}

export class Stage {
  private readonly members: Member[] = [];
  private now: Member | null = null;
  private clock: ReturnType<typeof setTimeout> | undefined;

  /** Members take their turns in the order they join, which is that of the page. */
  join(performer: Performer) {
    const member: Member = { ...performer, seen: false, played: false };
    this.members.push(member);
    return {
      seen: (seen: boolean) => {
        member.seen = seen;
        if (seen) this.next();
      },
      /** It plays now, whoever started it. */
      take: () => {
        const before = this.now;
        this.now = member;
        member.played = true;
        if (before && before !== member) before.pause();
      },
      /** It stopped, or somebody moved it by hand: it does not start by itself again. */
      done: () => {
        member.played = true;
        this.free(member);
      },
      leave: () => {
        this.members.splice(this.members.indexOf(member), 1);
        this.free(member);
      },
    };
  }

  private free(member: Member) {
    if (this.now !== member) return;
    this.now = null;
    clearTimeout(this.clock);
    this.clock = setTimeout(() => this.next(), PAUSE_MS);
  }

  private next() {
    if (this.now) return;
    const member = this.members.find((one) => one.seen && !one.played);
    if (!member) return;
    this.now = member;
    member.played = true;
    member.start();
  }
}

export const stage = new Stage();

/** Whether the system asks for no movement. */
export const isStill = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Says when `element` is in view: all of it, or as much as the window can show. Never, in a browser
 * that cannot tell. Returns what stops the watching.
 */
export function watch(element: Element, say: (seen: boolean) => void): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  const observer = new IntersectionObserver(
    (entries) => {
      const last = entries.at(-1);
      if (!last) return;
      const room = last.rootBounds?.height ?? 0;
      const fills = room > 0 && last.intersectionRect.height >= room * 0.8;
      say(last.intersectionRatio >= 0.9 || fills);
    },
    { threshold: [0, 0.25, 0.5, 0.75, 0.9, 1] },
  );
  observer.observe(element);
  return () => observer.disconnect();
}
