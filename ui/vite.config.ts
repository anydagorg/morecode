import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

// A test of a time budget measures the wall clock, so no other test file may run beside it.
const TIMING = "**/*.timing.test.{ts,tsx}";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so one build works at `/` and under `morecode://`. Routes are in the hash.
  base: "./",
  // `themes/` is at the repository root.
  server: { fs: { allow: [".."] } },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    // The groups run one after the other: first every other file in parallel, then the timing ones.
    projects: [
      {
        extends: true,
        test: {
          name: "tests",
          exclude: [...configDefaults.exclude, TIMING],
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: "timing",
          include: [TIMING],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
