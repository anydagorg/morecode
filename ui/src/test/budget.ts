/*
 * How a test that bounds a time holds on a busy machine: the UI's counterpart of
 * `crates/morecode-judge/tests/load/mod.rs`. The strict bound applies when at least one CPU was idle
 * on average while it was measured (`/proc/stat`), and always under `MORECODE_REQUIRE_TIME_BUDGETS`,
 * which CI sets. Only a machine with no CPU to spare gets the looser bound, which a real regression
 * still exceeds.
 */

/** The time of all CPUs, in `/proc/stat`'s ticks, at one moment. */
export interface CpuTime {
  busy: number;
  total: number;
  cpus: number;
}

/** The two bounds of a measurement, in milliseconds. */
export interface Budget {
  spare: number;
  busy: number;
}

// The tests run in Node, but the UI's type-checking has no Node types: this is the little of
// `process` that is used, and `getBuiltinModule` (Node 22.3 and later) gives `fs` without an import.
interface NodeProcess {
  env?: Record<string, string | undefined>;
  getBuiltinModule?: (
    id: "fs",
  ) => { readFileSync(path: string, encoding: "utf8"): string } | undefined;
}
const node = (globalThis as { process?: NodeProcess }).process;

/** The CPUs' time so far, or `undefined` where `/proc/stat` cannot say (not Linux). */
export function cpuTime(): CpuTime | undefined {
  let stat: string | undefined;
  try {
    stat = node?.getBuiltinModule?.("fs")?.readFileSync("/proc/stat", "utf8");
  } catch {
    return undefined;
  }
  const [first = "", ...rest] = (stat ?? "").split("\n");
  if (!first.startsWith("cpu ")) return undefined;
  // user, nice, system, idle, iowait, irq, softirq, steal; the guest times that follow are already in
  // user and nice.
  const fields = first.slice(4).trim().split(/\s+/).slice(0, 8).map(Number);
  if (fields.length < 8 || fields.some(Number.isNaN)) return undefined;
  const total = fields.reduce((sum, field) => sum + field, 0);
  const [, , , idle = 0, iowait = 0] = fields;
  return {
    busy: total - idle - iowait,
    total,
    cpus: rest.filter((line) => line.startsWith("cpu")).length,
  };
}

/**
 * Whether at least one CPU was idle, on average, from `start` to `end`. A machine that cannot say,
 * or that counted nothing in so short a while, is taken to have one: the strict bound.
 */
export function hadCpuToSpare(start: CpuTime | undefined, end: CpuTime | undefined): boolean {
  if (!start || !end) return true;
  const total = end.total - start.total;
  if (total <= 0) return true;
  const busyCpus = ((end.busy - start.busy) / total) * end.cpus;
  return end.cpus - busyCpus >= 1;
}

/** The bound that applies: the strict one with a CPU to spare, or under `MORECODE_REQUIRE_TIME_BUDGETS`. */
export function limitFor(budget: Budget, cpuToSpare: boolean): number {
  const required = (node?.env?.MORECODE_REQUIRE_TIME_BUDGETS ?? "") !== "";
  return cpuToSpare || required ? budget.spare : budget.busy;
}
