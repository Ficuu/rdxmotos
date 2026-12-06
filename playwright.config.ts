import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas end-to-end contra un build de producción.
 *
 *   1. Base de prueba vacía con las migraciones aplicadas:
 *        DATABASE_URL=$DATABASE_URL_E2E npx prisma migrate deploy
 *   2. npm run build
 *   3. DATABASE_URL_E2E=postgresql://... npm run test:e2e
 *      Corre en Chromium, Firefox y WebKit; para uno solo: npm run test:e2e -- --project=firefox
 *
 * Cada test arranca con los mismos datos (ver e2e/support/data.ts): la base de DATABASE_URL_E2E se vacía.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const HTTPS_PORT = PORT + 343;
const baseURL = `http://localhost:${PORT}`;
// WebKit no guarda cookies Secure en http://localhost: entra por un proxy HTTPS (ver e2e/support/https-proxy.mjs).
const httpsURL = `https://localhost:${HTTPS_PORT}`;

if (!process.env.DATABASE_URL_E2E) {
  throw new Error("Falta DATABASE_URL_E2E: las pruebas end-to-end vacían esa base.");
}

export default defineConfig({
  testDir: "e2e",
  // Comparten una base y la reinician en cada test: de a uno.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/e2e.json" }]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL,
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } },
    { name: "firefox", use: { ...devices["Desktop Firefox"], viewport: { width: 1366, height: 900 } } },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"], viewport: { width: 1366, height: 900 }, baseURL: httpsURL, ignoreHTTPSErrors: true },
    },
  ],
  webServer: [
    {
      // Mismo servidor que en producción (output standalone), con los archivos estáticos al lado.
      command: "cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/ && node .next/standalone/server.js",
      url: `${baseURL}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NODE_ENV: "production",
        PORT: String(PORT),
        HOSTNAME: "127.0.0.1",
        DATABASE_URL: process.env.DATABASE_URL_E2E,
        APP_URL: baseURL,
        // Valor de prueba, no es un secreto real.
        SESSION_SECRET: "e2e-session-secret-solo-para-pruebas-locales-0001",
        UPLOADS_DIR: path.resolve("e2e/.uploads"),
      },
    },
    {
      command: `node e2e/support/https-proxy.mjs ${HTTPS_PORT} ${PORT}`,
      url: `${httpsURL}/api/health`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
