import { defineConfig, devices } from "@playwright/test";

const runtime = process.env.ELECTIONOPEN_TEST_RUNTIME === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: "http://127.0.0.1:4183", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: {
    command: runtime
      ? "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4183"
      : "python tests/serve_static.py",
    env: runtime
      ? { ELECTIONOPEN_RUNTIME: "1", VERCEL_ENV: "preview" }
      : undefined,
    url: "http://127.0.0.1:4183/it/",
  },
});
