import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/{shared,sdk}/src/**/*.test.ts", "apps/worker/src/**/*.test.ts"],
    environment: "node"
  }
});
