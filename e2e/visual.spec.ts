import { expect, type Page, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // Remote fonts make baselines depend on Google Fonts availability; block them so layout is deterministic.
  await page.route(/fonts\.(?:googleapis|gstatic)\.com/, (route) => route.abort());
});

const snap = async (page: Page, name: string) => {
  await page.locator("h1").first().waitFor();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(name);
};

test("home", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Shop on credit, powered by Nedbank" })).toBeVisible();
  await snap(page, "home.png");
});

test("projects", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Build a whole project" })).toBeVisible();
  await snap(page, "projects.png");
});

test("search", async ({ page }) => {
  await page.goto("/search");
  await snap(page, "search.png");
});

test("templates", async ({ page }) => {
  await page.goto("/templates");
  await snap(page, "templates.png");
});

test("coverage", async ({ page }) => {
  await page.goto("/coverage");
  await snap(page, "coverage.png");
});

test("support", async ({ page }) => {
  await page.goto("/support");
  await snap(page, "support.png");
});

test("rewards", async ({ page }) => {
  await page.goto("/rewards");
  await snap(page, "rewards.png");
});

test("terms", async ({ page }) => {
  await page.goto("/terms-and-conditions");
  await snap(page, "terms.png");
});

test("empty cart", async ({ page }) => {
  await page.goto("/cart");
  await snap(page, "cart-empty.png");
});

test("checkout", async ({ page }) => {
  await page.goto("/projects");
  await page.locator("#b-roof button").click();
  await expect(page).toHaveURL(/\/cart/);
  await page.goto("/checkout");
  await snap(page, "checkout.png");
});

test("console login", async ({ page }) => {
  await page.goto("http://127.0.0.1:4322/login");
  await expect(page.getByRole("heading", { name: "CSMS console" })).toBeVisible();
  await snap(page, "console-login.png");
});
