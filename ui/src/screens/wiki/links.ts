/*
 * The wiki's links: `wiki:<slug>` and `wiki:<slug>#section` in a pack's Markdown
 * (`docs/architecture/content.md`, "Wiki pages"), and the app's routes to them.
 */

import { lessonPath } from "../learn/paths";

export const WIKI_SCHEME = "wiki:";

/** The server's rule for a slug: lowercase letters, digits and single hyphens. */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A page's address: a lesson of Learn. */
export const wikiPath = lessonPath;

/** Where a `wiki:` URL leads in the app; null for any other URL, or one that names no page. */
export function wikiTarget(url: string): { slug: string; pathname: string; hash: string } | null {
  if (!url.startsWith(WIKI_SCHEME)) return null;
  const rest = url.slice(WIKI_SCHEME.length);
  const at = rest.indexOf("#");
  const slug = at < 0 ? rest : rest.slice(0, at);
  if (!SLUG.test(slug)) return null;
  return { slug, pathname: wikiPath(slug), hash: at < 0 ? "" : rest.slice(at) };
}

/**
 * The name a `#section` gives a heading, as GitHub makes it: lowercase, without punctuation, a
 * hyphen for each space.
 */
export const headingSlug = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replace(/ /g, "-");

/** A URL's hash arrives percent-encoded; one typed by hand may not decode. */
function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * The heading of `page` that the URL's `hash` names. A repeated heading is `name-1`, `name-2` and
 * so on, as on GitHub.
 */
export function findSection(page: Element, hash: string): HTMLElement | undefined {
  const wanted = headingSlug(decoded(hash.replace(/^#/, "")));
  if (!wanted) return;
  const seen = new Map<string, number>();
  for (const heading of page.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")) {
    const name = headingSlug(heading.textContent ?? "");
    const before = seen.get(name) ?? 0;
    seen.set(name, before + 1);
    if ((before === 0 ? name : `${name}-${before}`) === wanted) return heading;
  }
}
