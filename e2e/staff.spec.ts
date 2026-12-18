import { expect, test } from "@playwright/test";

test("manager signs in and reviews the order queue", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();

  await expect(page).toHaveURL("http://127.0.0.1:4322/");
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Orders" }).click();
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
  const firstOrder = page.locator('a[href^="/orders/"]').first();
  await expect(firstOrder).toBeVisible();
  await firstOrder.click();
  await expect(page.getByText(/AA-\d{8}-[A-Z0-9]+/).first()).toBeVisible();

  await page.goto("/audit");
  await expect(page.getByRole("heading", { name: "Roles and audit", exact: true })).toBeVisible();
});

test("management can open settings", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("mgmt@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("mgmt");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
});
