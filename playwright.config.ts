import { defineConfig, devices } from "@playwright/test";

const PORT = 4110;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { ...devices["Desktop Chrome"], baseURL, trace: "retain-on-failure" },
  webServer: { command: "bun run start", env: { PORT: String(PORT) }, url: baseURL },
});
