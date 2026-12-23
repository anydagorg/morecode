import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PAUSE_MS, Stage } from "./stage";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Three animations of a page, and what happens to them. */
function page() {
  const stage = new Stage();
  const log: string[] = [];
  const members = ["a", "b", "c"].map((name) =>
    stage.join({
      start: () => log.push(`${name} starts`),
      pause: () => log.push(`${name} pauses`),
    }),
  ) as [ReturnType<Stage["join"]>, ReturnType<Stage["join"]>, ReturnType<Stage["join"]>];
  return { log, members };
}

test("those in view play one after the other, in the order of the page, and once", () => {
  const { log, members } = page();
  const [a, b, c] = members;
  b.seen(true);
  expect(log).toEqual(["b starts"]);
  c.seen(true);
  a.seen(true);
  expect(log).toHaveLength(1);
  b.done();
  vi.advanceTimersByTime(PAUSE_MS - 1);
  expect(log).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(log).toEqual(["b starts", "a starts"]);
  a.done();
  vi.advanceTimersByTime(PAUSE_MS);
  c.done();
  for (const one of members) one.seen(false);
  for (const one of members) one.seen(true);
  vi.advanceTimersByTime(60_000);
  expect(log).toEqual(["b starts", "a starts", "c starts"]);
});

test("one that is out of view waits, and one moved by hand never starts by itself", () => {
  const { log, members } = page();
  const [a, b] = members;
  a.done();
  a.seen(true);
  b.seen(true);
  expect(log).toEqual(["b starts"]);
});

test("one that somebody starts stops the one that plays", () => {
  const { log, members } = page();
  const [a, b] = members;
  a.seen(true);
  b.take();
  expect(log).toEqual(["a starts", "a pauses"]);
  // What it says when it has stopped does not end the turn of the other.
  a.done();
  members[2].seen(true);
  vi.advanceTimersByTime(PAUSE_MS);
  expect(log).toHaveLength(2);
  b.done();
  vi.advanceTimersByTime(PAUSE_MS);
  expect(log.at(-1)).toBe("c starts");
});

test("one that leaves the page gives its turn to the next", () => {
  const { log, members } = page();
  members[0].seen(true);
  members[1].seen(true);
  members[0].leave();
  vi.advanceTimersByTime(PAUSE_MS);
  expect(log).toEqual(["a starts", "b starts"]);
});
