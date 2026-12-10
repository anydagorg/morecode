import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so one build works at `/` and under `morecode://`. Routes are in the hash.
  base: "./",
  // `themes/` and `docs/api/` are at the repository root.
  server: { fs: { allow: [".."] } },
  test: { environment: "jsdom", setupFiles: ["src/test/setup.ts"] },
});
