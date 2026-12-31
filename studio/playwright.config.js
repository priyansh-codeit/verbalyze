import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:8092",
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: {
    command: "cd .. && python -m uvicorn backend.main:app --port 8092",
    url: "http://127.0.0.1:8092/api/config",
    env: {
      DATABASE_URL: "sqlite:///browser-test.sqlite",
      OLLAMA_MODEL: "",
      JUDGE0_URL: "",
    },
  },
});
