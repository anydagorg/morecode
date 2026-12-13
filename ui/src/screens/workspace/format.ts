import type { Schemas } from "../../api/client";

type Verdict = Schemas["Verdict"];

/** As the CLI writes them. */
export const VERDICTS: Record<Verdict, string> = {
  accepted: "Accepted",
  too_slow: "Works, but too slow",
  too_much_memory: "Works, but uses too much memory",
  too_slow_and_too_much_memory: "Works, but too slow and uses too much memory",
  wrong_answer: "Wrong answer",
  time_limit: "Too slow to finish",
  memory_limit: "Memory limit exceeded",
  runtime_error: "Runtime error",
  syntax_error: "Syntax error",
  cancelled: "Cancelled",
  internal_error: "Internal error",
};

export const verdictClass = (verdict: Verdict) =>
  verdict === "accepted"
    ? "mc-verdict-pass"
    : verdict === "cancelled"
      ? "mc-verdict-stopped"
      : "mc-verdict-fail";

/** The judge counts what is used beyond an empty run, which for a small solution is nothing. */
export function formatMemory(bytes: number | null): string {
  if (bytes === null) return "–";
  const megabytes = bytes / 1024 / 1024;
  return megabytes < 0.1 ? "< 0.1 MB" : `${megabytes.toFixed(megabytes < 100 ? 1 : 0)} MB`;
}

/** A runtime over the reference solution's, as the CLI writes it: `1.2×`, `852×`. */
export const formatRatio = (ratio: number) =>
  `${ratio.toFixed(ratio < 0.095 ? 2 : ratio < 9.95 ? 1 : 0)}×`;

/** How long a stopped run went on: `10 s`. */
export const formatSeconds = (ns: number) => `${Math.max(1, Math.floor(ns / 1e9))} s`;

export const formatWhen = (at: number) =>
  new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** A longer value is cut on screen: a case may be megabytes long. */
export const SHOWN = 10_000;

export function cut(text: string): string {
  if (text.length <= SHOWN) return text;
  return `${text.slice(0, SHOWN)}… (${text.length} characters in all)`;
}

export const compact = (value: unknown) => cut(JSON.stringify(value) ?? "null");
