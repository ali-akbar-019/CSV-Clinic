import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// VITE_BASE lets the live demo be hosted under a sub path such as /csv-clinic/.
export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
  },
});
