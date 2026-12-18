import { expect, test } from "vitest";
import { whenSaid } from "./when";

test("yesterday is the day before, not a day of hours", () => {
  const now = new Date(2026, 11, 14, 9, 0).getTime();
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).getTime();
  expect(whenSaid(at(14, 1), now)).toBe("8 hours ago");
  expect(whenSaid(at(13, 23), now)).toBe("Yesterday");
  expect(whenSaid(at(13, 1), now)).toBe("Yesterday");
  expect(whenSaid(at(12, 23), now)).toBe("2 days ago");
  expect(whenSaid(at(8, 23), now)).toBe("6 days ago");
  expect(whenSaid(at(7, 9), now)).toBe("7 Dec");
  expect(whenSaid(new Date(2025, 11, 31, 9, 0).getTime(), now)).toBe("31 Dec 2025");
  // Over midnight by a few minutes is still minutes.
  expect(whenSaid(now - 9 * 3600_000 - 60_000, now - 9 * 3600_000 + 60_000)).toBe("2 minutes ago");
});
