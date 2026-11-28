import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // relative base + hash routing: the build works under any path (GitHub Pages project URL) without server rewrites
  base: "./",
  plugins: [react()],
  build: { target: "es2023" },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
