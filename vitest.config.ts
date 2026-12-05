import "dotenv/config";
import path from "node:path";
import { defineConfig } from "vitest/config";

const resolve = { alias: { "@": path.resolve(import.meta.dirname, "src") } };

export default defineConfig({
  resolve,
  test: {
    environment: "node",
    projects: [
      { resolve, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" } },
      // Los de integración comparten una misma base de prueba y la vacían: van de a un archivo.
      { resolve, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], environment: "node", fileParallelism: false } },
    ],
  },
});
