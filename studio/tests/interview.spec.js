import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/#studio");
  await expect(page.locator("h1")).toContainText("Think out loud");
});
test("interview, adaptive follow-up, score, retry and history", async ({
  page: p,
}) => {
  await p.getByLabel("Core questions").selectOption("1");
  await p.getByText("Start interview").click();
  await p
    .getByLabel("Your answer")
    .fill("I used React because the app had 3 views.");
  await p.getByText("Submit answer").click();
  await p.getByText("Continue").click();
  await expect(p.getByText(/Follow-up ·/)).toBeVisible();
  await p.getByText("Skip", { exact: true }).click();
  await p.getByText("Continue").click();
  await expect(p.getByText("Session review", { exact: false })).toBeVisible();
  await p.getByText("Retry question").first().click();
  await p
    .getByLabel("Your answer")
    .fill("I used React and measured 30 requests because I needed a baseline.");
  await p.getByText("Submit answer").click();
  await p.getByText("Continue").click();
  await expect(p.getByText(/Previous attempt/)).toBeVisible();
  await p.reload();
  await p.getByText("Progress", { exact: true }).click();
  await expect(p.locator(".history")).toHaveCount(2);
});
test("mobile repository walkthrough", async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 812 });
  expect(await p.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(
    375,
  );
  await p.getByText("Defend your code").click();
  await p.getByText("Or paste a function").click();
  await p
    .getByLabel("Source snippet")
    .fill("def calculate_cost(cost):\n    return 2 * cost");
  await p.getByText("Start interview").click();
  await expect(p.locator(".room h2")).toContainText("calculate_cost");
  expect(await p.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(
    375,
  );
});
test("Monaco runs all four JavaScript cases", async ({ page: p }) => {
  await p.getByText("Live coding").click();
  await p.getByText("Start interview").click();
  await p.locator(".monaco-editor .view-lines").first().click();
  await p.keyboard.press("Control+a");
  await p.keyboard.insertText(
    'function solve(input){return Math.max(...input.split(" ").map(Number))}',
  );
  await p.getByText("Run tests").click();
  await expect(
    p.getByRole("status").filter({ hasText: "Hidden 3" }),
  ).toContainText("Hidden 3 ✓");
});
test("account persists across reload and signs out", async ({ page: p }) => {
  await p.getByText("Sign in").click();
  await p.getByText("Create account").click();
  const email = "interview" + Date.now() + "@example.org";
  await p.getByLabel("Email").fill(email);
  await p.getByLabel(/Password/).fill("practice-account-123");
  await p.getByText("Create account", { exact: true }).click();
  await expect(p.getByText("Account", { exact: true })).toBeVisible();
  await p.reload();
  await p.getByText("Account", { exact: true }).click();
  await expect(p.getByText(email)).toBeVisible();
  await p.getByText("Sign out").click();
  await expect(p.getByText("Sign in")).toBeVisible();
});
test("consented audio survives review and replay", async ({ page: p }) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", { value: undefined });
    Object.defineProperty(window, "webkitSpeechRecognition", {
      value: undefined,
    });
  });
  await p.getByText("Save audio for replay on this device").click();
  await p.getByText("Start interview").click();
  await p.getByText("Use mic").click();
  await expect(p.getByText("Stop mic")).toBeVisible();
  await p.waitForTimeout(900);
  await p.getByText("Stop mic").click();
  await p
    .getByLabel("Your answer")
    .fill("I measured the impact of the change.");
  await p.getByText("Submit answer").click();
  await expect(p.locator("audio")).toBeVisible();
  await p.getByText("End & save").click();
  await p.reload();
  await p.getByText("Progress", { exact: true }).click();
  await p.locator(".history").first().click();
  await expect(p.locator("audio")).toBeVisible();
  await p.locator("audio").evaluate((audio) => audio.play());
});
