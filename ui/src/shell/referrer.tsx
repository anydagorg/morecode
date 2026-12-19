/*
 * Where a card session or a quiz was opened from (S10, B3): the one back in its bar is named after
 * it and goes there, and the screen is opened from the Cards & quizzes page, a lesson's Practice
 * section, Today or Review, none of which tells it so. The shell sees every location go by
 * (`Referrer.see`, once for each, in its own render) and keeps the place that came before the
 * session screen. With none (the first screen of the window, or a reload) the back is Cards & quizzes.
 *
 * A session screen can lead away and come back: a quiz's link to the lesson part, and Back from it.
 * That is not a new way in, so the place it was first opened from is kept for as long as the
 * screen comes back from where it went.
 */
import { createContext, type ReactNode, useContext, useRef } from "react";
import { useLocation } from "react-router";
import { isSessionPath } from "../addresses";

/** An address, as a `Link` takes it. */
export interface Place {
  readonly pathname: string;
  readonly search: string;
}

const same = (a: Place, b: Place) => a.pathname === b.pathname && a.search === b.search;

export class Referrer {
  #last: { key: string; place: Place } | null = null;
  #origin: { screen: string; from: Place | null; wentTo: Place | null } | null = null;

  /** A location the router is at; the same one again changes nothing. */
  see(key: string, place: Place): void {
    const before = this.#last;
    if (before?.key === key) return;
    this.#last = { key, place };
    const origin = this.#origin;
    const arrived = isSessionPath(place.pathname);
    const left = before !== null && isSessionPath(before.place.pathname);
    if (arrived) {
      if (left && before.place.pathname === place.pathname) return;
      // From another session screen, what that was opened from is the place.
      const from = left ? (origin?.from ?? null) : (before?.place ?? null);
      const back =
        origin?.screen === place.pathname &&
        before !== null &&
        origin.wentTo !== null &&
        same(origin.wentTo, before.place);
      if (!back) this.#origin = { screen: place.pathname, from, wentTo: null };
      else if (origin) this.#origin = { ...origin, wentTo: null };
    } else if (left && origin) {
      this.#origin = { ...origin, wentTo: place };
    }
  }

  /** The place the session screen at `pathname` was opened from; null when it is not known. */
  openedFrom(pathname: string): Place | null {
    return this.#origin?.screen === pathname ? this.#origin.from : null;
  }
}

const Tracker = createContext<Referrer | null>(null);

export function ReferrerProvider({ children }: { children: ReactNode }) {
  const referrer = useRef<Referrer>(null);
  referrer.current ??= new Referrer();
  const { key, pathname, search } = useLocation();
  // In this render, so that the screen drawn for the location asks after it was seen.
  referrer.current.see(key, { pathname, search });
  return <Tracker value={referrer.current}>{children}</Tracker>;
}

/** The shell's tracker, which each screen asks where it came from; none outside the shell. */
export const useReferrer = (): Referrer | null => useContext(Tracker);
