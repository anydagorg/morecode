/*
 * Where Problems in the sidebar leads and what it says it does (docs/architecture/ui.md,
 * "Problems"). On the list it goes one level up (`practice/up.ts`); on a problem, up to where it
 * was opened from (the workspace's "‹ Problems"); from any other screen it returns to where you last
 * were in the list, exactly.
 */
import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { type Api, unwrap } from "../api/client";
import { useApi } from "../api/context";
import { PROBLEM_PATH, PROBLEMS, problemsAddress } from "../screens/practice/address";
import { practicePlace } from "../screens/practice/place";
import { placeAt, problemUp, screenUp, setOf, topicOf } from "../screens/practice/up";
import { leaveOpen, resumed, visitedProblems } from "../screens/problems/lastOpened";
import { fetchSet, fetchSets, holds } from "../screens/problems/sets";

interface Tab {
  readonly to: { readonly pathname: string; readonly search: string };
  readonly title?: string;
  readonly active: boolean;
  /** Said when the tab is pressed, before it moves. */
  readonly onPress?: () => void;
}

/** The names of the sets, read once one is needed. */
const titles = new WeakMap<Api, Map<string, string>>();

/** The set's name, or `undefined` until it is known (or when it cannot be read). */
function useSetTitle(api: Api, id: string | undefined): string | undefined {
  const [, known] = useState(0);
  const asked = id !== undefined && id !== "";
  const title =
    id === "" ? "All problems" : id === undefined ? undefined : titles.get(api)?.get(id);
  useEffect(() => {
    if (!asked || title !== undefined) return;
    let stale = false;
    fetchSets(api).then(
      (all) => {
        const names = titles.get(api) ?? new Map<string, string>();
        for (const set of all) names.set(set.id, set.title);
        titles.set(api, names);
        if (!stale) known((n) => n + 1);
      },
      () => {},
    );
    return () => {
      stale = true;
    };
  }, [api, asked, title]);
  return title;
}

interface Elsewhere {
  readonly key: string;
  /** The problem's main topic; none while its topics are hidden. */
  readonly topic: string | undefined;
  /** The place's set holds the problem. */
  readonly holds: boolean;
}

/**
 * For a problem opened from elsewhere (a wiki page, Today, a review), what its topic and the set of
 * the list's place say of where it goes up to.
 */
function useElsewhere(api: Api, slug: string | undefined, setId: string): Elsewhere | undefined {
  const key = slug === undefined ? null : `${slug}\0${setId}`;
  const [found, setFound] = useState<Elsewhere>();
  useEffect(() => {
    if (key === null || slug === undefined) return;
    const controller = new AbortController();
    const read = async (): Promise<Elsewhere> => {
      const problem = unwrap(
        await api.client.GET("/api/problems/{slug}", {
          params: { path: { slug } },
          signal: controller.signal,
        }),
      );
      const topic = problem.topics_hidden ? undefined : problem.topics[0];
      // A set that cannot be read is no set that holds it.
      const inSet =
        setId === "" ||
        (await fetchSet(api, setId).then(
          (set) => holds(set, slug),
          () => false,
        ));
      return { key, topic, holds: inSet };
    };
    read().then(
      (answer) => {
        if (!controller.signal.aborted) setFound(answer);
      },
      () => {},
    );
    return () => controller.abort();
  }, [api, key, slug, setId]);
  return found?.key === key ? found : undefined;
}

const decoded = (slug: string | undefined) =>
  slug === undefined ? undefined : decodeURIComponent(slug);

/**
 * Where Problems leads. Pressed on the list itself it goes one level up: with a topic, to the whole
 * set; with a search or filters, to them cleared; at the bare set it stays. Pressed on a problem it
 * goes to the place it was opened from, at its topic, and the problem stays the open one. From any
 * other screen it leads to where you last were in the list: the open problem, or, once you have
 * gone up from it, the place.
 */
export function usePracticeTab(): Tab {
  const api = useApi();
  const { pathname, search } = useLocation();
  // Told of every move, for the next screen's tab.
  useEffect(() => visitedProblems(api, pathname, search), [api, pathname, search]);
  const onPractice = pathname === PROBLEMS;
  const slug = decoded(PROBLEM_PATH.exec(pathname)?.[1]);
  const place = practicePlace(api).search.replace(/^\?/, "");

  // On a problem: where it was opened from, or what its topic says for one opened from elsewhere.
  const from = slug === undefined ? null : problemUp(search, place);
  const elsewhere = useElsewhere(api, from === null ? slug : undefined, setOf(place));
  let target: string | null = null;
  if (onPractice) {
    target = screenUp(search);
  } else if (slug !== undefined) {
    target =
      from ??
      (elsewhere?.topic !== undefined ? placeAt(place, elsewhere.topic, elsewhere.holds) : place);
  }
  const setTitle = useSetTitle(api, target === null ? undefined : setOf(target));

  if (onPractice) {
    return {
      to: { pathname: PROBLEMS, search: target === null ? search : `?${target}` },
      ...(target !== null && setTitle !== undefined && { title: `Up to ${setTitle}` }),
      active: true,
    };
  }
  if (slug !== undefined) {
    const topic = topicOf(target ?? "");
    const named = topic || setTitle;
    return {
      to: problemsAddress(target ?? ""),
      ...(named && { title: `Up to ${named}` }),
      active: true,
      onPress: () => leaveOpen(api),
    };
  }
  const open = resumed(api);
  if (open) {
    return {
      to: { pathname: open.pathname, search: open.search },
      title: `Back to ${open.title ?? open.slug}`,
      active: false,
    };
  }
  return { to: problemsAddress(practicePlace(api).search), active: false };
}
