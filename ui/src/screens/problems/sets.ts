/*
 * The problem sets: the requests, and the one piece of the server's rules the page repeats so that
 * a move shows at once (`docs/architecture/ui.md`, "Problem sets").
 */
import { type Api, type Schemas, unwrap } from "../../api/client";

export type SetSummary = Schemas["SetSummary"];
export type ProblemSet = Schemas["ProblemSet"];

const writes = new WeakMap<Api, Promise<unknown>>();

/**
 * Writes go one after the other, in the order they were asked for: a move means a place in the list
 * as the moves before it left it.
 */
function write<T>(api: Api, send: () => Promise<T>): Promise<T> {
  const done = (writes.get(api) ?? Promise.resolve()).then(send);
  writes.set(
    api,
    done.catch(() => {}),
  );
  return done;
}

/** A read waits for the writes before it, so that it cannot miss one. */
async function settled(api: Api) {
  await writes.get(api);
}

export async function fetchSets(api: Api, signal?: AbortSignal): Promise<SetSummary[]> {
  await settled(api);
  return unwrap(await api.client.GET("/api/sets", { signal: signal ?? null }));
}

export async function fetchSet(api: Api, id: string): Promise<ProblemSet> {
  await settled(api);
  return unwrap(await api.client.GET("/api/sets/{id}", { params: { path: { id } } }));
}

export const createList = (api: Api, title: string) =>
  write(api, async () => unwrap(await api.client.POST("/api/sets", { body: { title } })));

export const renameList = (api: Api, id: string, title: string) =>
  write(api, async () =>
    unwrap(await api.client.PATCH("/api/sets/{id}", { params: { path: { id } }, body: { title } })),
  );

export const deleteList = (api: Api, id: string) =>
  write(api, async () => {
    unwrap(await api.client.DELETE("/api/sets/{id}", { params: { path: { id } } }));
  });

export const addToList = (api: Api, id: string, slug: string) =>
  write(api, async () =>
    unwrap(
      await api.client.PUT("/api/sets/{id}/problems/{slug}", { params: { path: { id, slug } } }),
    ),
  );

export const removeFromList = (api: Api, id: string, slug: string) =>
  write(api, async () =>
    unwrap(
      await api.client.DELETE("/api/sets/{id}/problems/{slug}", {
        params: { path: { id, slug } },
      }),
    ),
  );

export const moveInList = (api: Api, id: string, slug: string, position: number) =>
  write(api, async () =>
    unwrap(
      await api.client.PATCH("/api/sets/{id}/problems/{slug}", {
        params: { path: { id, slug } },
        body: { position },
      }),
    ),
  );

/** Whether the set holds the problem, one that no pack has now included. */
export const holds = (set: ProblemSet, slug: string) =>
  set.sections.some((section) => section.problems.some((problem) => problem.slug === slug)) ||
  set.missing.some((problem) => problem.slug === slug);

/**
 * One of your sets (it has one section) with a problem moved to `position`, from 0, as the server
 * moves it: past the end is the end, and the others keep their order.
 */
export function moved(set: ProblemSet, slug: string, position: number): ProblemSet {
  const [section] = set.sections;
  if (!section) return set;
  const items = [
    ...section.problems.map((entry) => ({ slug: entry.slug, at: entry.position, entry })),
    ...set.missing.map((gone) => ({ slug: gone.slug, at: gone.position, entry: null })),
  ].sort((a, b) => a.at - b.at);
  const from = items.findIndex((one) => one.slug === slug);
  if (from < 0) return set;
  items.splice(position, 0, ...items.splice(from, 1));
  return {
    ...set,
    sections: [
      {
        ...section,
        problems: items.flatMap((one, at) => (one.entry ? { ...one.entry, position: at } : [])),
      },
    ],
    missing: items.flatMap((one, at) => (one.entry ? [] : { slug: one.slug, position: at })),
  };
}
