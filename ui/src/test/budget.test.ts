import { afterEach, expect, test, vi } from "vitest";
import { type CpuTime, cpuTime, hadCpuToSpare, limitFor } from "./budget";

const reading = (busy: number, idle: number, cpus = 4): CpuTime => ({
  busy,
  total: busy + idle,
  cpus,
});

afterEach(() => vi.unstubAllEnvs());

test("reads this machine's CPU time from /proc/stat, where there is one", () => {
  const now = cpuTime();
  if (now === undefined) return; // Not Linux: the bound is then always the strict one.
  expect(now.cpus).toBeGreaterThan(0);
  expect(now.total).toBeGreaterThan(0);
  expect(now.busy).toBeLessThanOrEqual(now.total);
});

test("a CPU is to spare when the CPUs were idle for at least one CPU's worth on average", () => {
  // Over four CPUs: 3.5 busy on average, so half a CPU is idle.
  expect(hadCpuToSpare(reading(0, 0), reading(350, 50))).toBe(false);
  // 2 busy on average: two CPUs' worth idle.
  expect(hadCpuToSpare(reading(0, 0), reading(200, 200))).toBe(true);
  // Every CPU busy, the whole while.
  expect(hadCpuToSpare(reading(0, 0), reading(400, 0))).toBe(false);
});

test("a machine that cannot say, or that counted nothing, is taken to have a CPU to spare", () => {
  expect(hadCpuToSpare(undefined, reading(400, 0))).toBe(true);
  expect(hadCpuToSpare(reading(10, 10), reading(10, 10))).toBe(true);
});

test("the strict bound holds with a CPU to spare, and the looser one only without", () => {
  const budget = { spare: 16, busy: 40 };
  // CI sets it, and it would hold the strict bound here too.
  vi.stubEnv("MORECODE_REQUIRE_TIME_BUDGETS", "");
  expect(limitFor(budget, true)).toBe(16);
  expect(limitFor(budget, false)).toBe(40);
});

test("MORECODE_REQUIRE_TIME_BUDGETS holds the strict bound however busy the machine is", () => {
  const budget = { spare: 16, busy: 40 };
  vi.stubEnv("MORECODE_REQUIRE_TIME_BUDGETS", "1");
  expect(limitFor(budget, false)).toBe(16);
  vi.stubEnv("MORECODE_REQUIRE_TIME_BUDGETS", "");
  expect(limitFor(budget, false)).toBe(40);
});
