import fc from "fast-check";
import { expect, test } from "vitest";
import { findSection, headingSlug, wikiTarget } from "./links";

const slug = fc.stringMatching(/^[a-z0-9]{1,8}(-[a-z0-9]{1,8}){0,3}$/);

test("a wiki link leads to its page, and to its section", () => {
  expect(wikiTarget("wiki:two-pointers")).toEqual({
    slug: "two-pointers",
    pathname: "/learn/two-pointers",
    hash: "",
  });
  expect(wikiTarget("wiki:two-pointers#traps")).toEqual({
    slug: "two-pointers",
    pathname: "/learn/two-pointers",
    hash: "#traps",
  });
  fc.assert(
    fc.property(slug, fc.string(), (name, section) => {
      expect(wikiTarget(`wiki:${name}`)).toEqual({
        slug: name,
        pathname: `/learn/${name}`,
        hash: "",
      });
      expect(wikiTarget(`wiki:${name}#${section}`)).toEqual({
        slug: name,
        pathname: `/learn/${name}`,
        hash: `#${section}`,
      });
    }),
  );
});

test("any other URL, or a name that is no slug, leads nowhere", () => {
  for (const url of [
    "wiki:",
    "wiki:#traps",
    "wiki:..",
    "wiki:a/b",
    "wiki:A",
    "https://a.org",
    "#x",
  ])
    expect(wikiTarget(url)).toBeNull();
  fc.assert(
    fc.property(fc.string(), (url) => {
      const target = wikiTarget(url);
      if (target) expect(target.pathname).toMatch(/^\/wiki\/[a-z0-9-]+$/);
    }),
  );
});

test("a heading's name is its own name", () => {
  expect(headingSlug("When to reach for it?")).toBe("when-to-reach-for-it");
  expect(headingSlug("Time & space")).toBe("time--space");
  fc.assert(
    fc.property(fc.string({ unit: "grapheme" }), (text) => {
      expect(headingSlug(headingSlug(text))).toBe(headingSlug(text));
    }),
  );
});

test("finds a heading by the URL's hash, counting repeated ones", () => {
  const page = document.createElement("div");
  page.innerHTML = "<h2>Traps</h2><p>Traps</p><h3>Étude de cas</h3><h2>Traps</h2>";
  const [first, accented, second] = page.querySelectorAll("h2, h3");
  expect(findSection(page, "#traps")).toBe(first);
  expect(findSection(page, "#traps-1")).toBe(second);
  expect(findSection(page, "#%C3%A9tude-de-cas")).toBe(accented);
  expect(findSection(page, "#Étude de cas")).toBe(accented);
  for (const hash of ["", "#", "#missing", "#%E0%A4%A"])
    expect(findSection(page, hash)).toBeUndefined();
});
