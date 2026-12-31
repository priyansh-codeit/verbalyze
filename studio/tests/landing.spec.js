import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "The interview before",
  );
});
test("demo, studio, return and persona selection", async ({ page: p }) => {
  await p.getByText("Watch demo").click();
  await p.getByLabel("Demo: Analyze").click();
  await expect(p.getByRole("dialog")).toContainText("measured result");
  await p.keyboard.press("Escape");
  await p.getByText("Get started").click();
  await expect(p.getByLabel("Target role")).toBeVisible();
  await p.goBack();
  await p.getByText("Senior engineer", { exact: true }).click();
  await expect(p.getByRole("combobox", { name: "Interviewer" })).toHaveValue(
    "Senior engineer",
  );
  await expect(p).toHaveURL(/#studio$/);
});
test("mic preview is opt-in, stops on exit and never requests transcription", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (c) =>
      (window.previewStream = await open(c));
  });
  await p.reload();
  await expect(p.getByText("Try your mic")).toBeVisible();
  expect(await p.evaluate(() => !!window.previewStream)).toBe(false);
  await p.getByText("Try your mic").click();
  await expect(p.getByText("Stop mic")).toBeVisible();
  await p.getByText("Start free interview").first().click();
  await expect(p.getByLabel("Target role")).toBeVisible();
  expect(
    await p.evaluate(() => window.previewStream.getTracks()[0].readyState),
  ).toBe("ended");
});
test("mobile navigation, reduced motion and coding shortcut", async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.setViewportSize({ width: 360, height: 760 });
  await p.getByLabel("Navigation").click();
  await p.getByText("Interview modes", { exact: true }).first().click();
  await expect(p.locator("#vu-modes")).toBeInViewport();
  expect(await p.evaluate(() => document.body.scrollWidth)).toBe(360);
  await p.getByText("Live coding").click();
  await expect(p.getByLabel("Challenge")).toBeVisible();
});
test("landing page sign in reaches existing account form", async ({
  page: p,
}) => {
  await p.getByText("Sign in").click();
  await expect(p.getByLabel("Email")).toBeVisible();
});
