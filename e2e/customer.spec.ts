import { expect, test } from "@playwright/test";

test("customer finances a roofing bundle through to an order", async ({ page }) => {
  const email = `e2e+${Date.now()}@example.com`;

  await page.goto("/projects");
  await page.locator("#b-roof button").click();
  await expect(page).toHaveURL(/\/cart/);

  await page.goto("/projects");
  await page.locator("#b-roof button").click();
  await expect(page).toHaveURL(/\/cart/);
  await page.getByRole("link", { name: "Checkout affordability" }).click();
  await expect(page.getByRole("heading", { name: "Checkout affordability" })).toBeVisible();

  await page.getByLabel("Full name").fill("E2E Customer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Mobile/).fill("0820000000");
  await page.getByRole("button", { name: "Continue to delivery" }).click();

  await expect(page.getByRole("heading", { name: "Where is the project?" })).toBeVisible();
  await page.getByLabel("Street address").fill("12 Test Road");
  await page.getByLabel("Suburb").fill("Umhlanga");
  await page.getByLabel("Town or city").fill("Durban");
  await page.getByLabel("Province").selectOption({ label: "KwaZulu-Natal" });
  await page.getByLabel("Postal code").fill("4319");
  await page.getByRole("button", { name: "See my credit offers" }).click();

  await expect(page.getByRole("heading", { name: "Your Nedbank offers" })).toBeVisible();
  await page.getByRole("button", { name: "Get my offers" }).click();

  await expect(page).toHaveURL(/order=AA-/);
  await expect(page.getByText("Amount to finance")).toBeVisible();
  const terms = page.locator('input[name="offer"]');
  await expect(terms.first()).toBeVisible();
  await terms.first().check();
  await page.getByRole("button", { name: "Review and accept" }).click();

  await expect(page.getByRole("heading", { name: "Review and accept" })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Accept and place the order" }).click();

  await expect(page).toHaveURL(/\/checkout\/decision\/approved/);
  await expect(page.getByRole("heading", { name: "Credit approved" })).toBeVisible();
  await expect(page.getByText(/Order reference:/)).toBeVisible();
  await page.getByRole("link", { name: "View your order" }).click();
  await expect(page).toHaveURL(/\/orders\/AA-\d+-[A-Z0-9]+/);
  await expect(page.getByText(/AA-\d{8}-[A-Z0-9]+/).first()).toBeVisible();
});
