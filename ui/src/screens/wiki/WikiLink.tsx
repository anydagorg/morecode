import { createContext, type MouseEvent, type ReactNode, useContext } from "react";
import { Link } from "react-router";
import { wikiPath } from "./links";

/** Opens a wiki page where the reader is: beside a problem, in its panel. */
export type WikiOpener = (slug: string, hash: string) => void;

const Opening = createContext<WikiOpener | null>(null);

export function WikiOpenProvider({ open, children }: { open: WikiOpener; children: ReactNode }) {
  return <Opening.Provider value={open}>{children}</Opening.Provider>;
}

/** The address of the lesson or part that shows a page, when it is known; null when not. */
export type WikiAddress = (slug: string) => string | null;

const Addresses = createContext<WikiAddress | null>(null);

/**
 * Where the learning path is known (Learn, a lesson), a link to a page goes straight to its lesson.
 * Elsewhere it goes to `#/wiki/<slug>`, which leads there by itself.
 */
export function WikiAddressProvider({
  address,
  children,
}: {
  address: WikiAddress;
  children: ReactNode;
}) {
  return <Addresses.Provider value={address}>{children}</Addresses.Provider>;
}

/** A click that the browser would follow as a normal link: a modified one is left to it. */
const plain = (event: MouseEvent<HTMLAnchorElement>) =>
  event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;

/**
 * A link to a wiki page. A plain click opens it in the panel when there is one, and its lesson
 * otherwise. A modified click keeps the link's `href`, so the full page opens as usual.
 */
export function WikiLink({
  slug,
  hash = "",
  rel,
  className,
  children,
}: {
  slug: string;
  hash?: string;
  rel?: string;
  className?: string;
  children: ReactNode;
}) {
  const open = useContext(Opening);
  const address = useContext(Addresses);
  const to = `${address?.(slug) ?? wikiPath(slug)}${hash}`;
  if (!open)
    return (
      <Link to={to} rel={rel} className={className}>
        {children}
      </Link>
    );
  return (
    <a
      href={`#${to}`}
      rel={rel}
      className={className}
      onClick={(event) => {
        if (!plain(event)) return;
        event.preventDefault();
        open(slug, hash);
      }}
    >
      {children}
    </a>
  );
}
