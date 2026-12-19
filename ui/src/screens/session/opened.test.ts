import { expect, test } from "vitest";
import { readOpened } from "./opened";

const read = (query: string) => readOpened(new URLSearchParams(query));

test("reads where an address says it was opened from", () => {
  expect(read("?from=cards")).toEqual({ from: "cards" });
  expect(read("?from=review")).toEqual({ from: "review" });
  expect(read("?all=1&from=wiki&page=cache-eviction")).toEqual({
    from: "wiki",
    page: "cache-eviction",
  });
});

test("an address without an origin, with an unknown one, or with a part missing, has none", () => {
  expect(read("")).toBeNull();
  expect(read("?all=1")).toBeNull();
  expect(read("?from=nowhere")).toBeNull();
  expect(read("?from=wiki")).toBeNull();
});
