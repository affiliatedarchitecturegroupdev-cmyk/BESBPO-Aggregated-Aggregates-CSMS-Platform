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

test("a QS drafts, management validates, then QS validation takes precedence", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("qs@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("qs");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/templates?id=solar");

  await expect(page.getByRole("heading", { name: "Builder: Solar and backup power" })).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
  await expect(page.locator("main").getByText("draft", { exact: true }).first()).toBeVisible();

  await page.goto("/logout");
  await page.goto("/login");
  await page.getByLabel("Work email").fill("mgmt@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("mgmt");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/templates?id=solar");
  await page.getByRole("button", { name: "Validate as management" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Template validated" })).toBeVisible();
  await expect(page.locator("main").getByText(/Validated by: mgmt/)).toBeVisible();

  await page.goto("/logout");
  await page.goto("/login");
  await page.getByLabel("Work email").fill("qs@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("qs");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/templates?id=solar");
  await page.getByRole("button", { name: "Validate as QS" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Template validated" })).toBeVisible();
  await expect(page.locator("main").getByText(/Validated by: qs/)).toBeVisible();

  await page.goto("/logout");
  await page.goto("/login");
  await page.getByLabel("Work email").fill("mgmt@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("mgmt");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/templates?id=solar");
  await expect(page.getByText("A quantity surveyor has validated this template. Only a QS can revise it.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save draft" })).toBeDisabled();
});

test("manager advances a project and posts a site update", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/projects");
  await expect(page.getByText("Create project")).toBeVisible();
  const ref = `T${Date.now()}`;
  await page.getByLabel("Reference").fill(ref);
  await page.getByLabel("Project name").fill("Test project");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Project created" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Test project" })).toBeVisible();
  await page.getByRole("button", { name: "Advance phase" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Project advanced" })).toBeVisible();
  await expect(page.getByText("Phase 2 of 5")).toBeVisible();
  await page.getByPlaceholder("What changed on site today?").fill("Roof trusses delivered.");
  await page.getByRole("button", { name: "Post update" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Site update posted" })).toBeVisible();
  await expect(page.getByText("Roof trusses delivered.")).toBeVisible();
});

test("manager imports an invoice and confirms the lines into a quoted application", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();

  await page.goto("/applications");
  await expect(page.getByRole("link", { name: "Import invoice PDF" })).toBeVisible();
  await page.getByRole("link", { name: "Import invoice PDF" }).click();
  await page.getByRole("link", { name: "Use the sample invoice" }).click();

  const invoiceNumber = `INV-E2E-${Date.now()}`;
  await page.getByLabel("Invoice number").fill(invoiceNumber);
  await page.getByLabel("Customer email").fill(`invoice.${Date.now()}@example.com`);
  await page.getByLabel("Customer name").fill("E2E Invoice Customer");
  await page.getByRole("button", { name: "Read invoice" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Invoice read" })).toBeVisible();
  await expect(page.getByRole("heading", { name: `Invoice ${invoiceNumber}` })).toBeVisible();
  await expect(page.getByText("Clay stock brick").first()).toBeVisible();
  await expect(page.getByText("Invoice total matches the lines")).toBeVisible();

  await page.getByRole("button", { name: "Confirm and create application" }).click();
  await expect(page.getByRole("heading", { name: /Order AA-/ })).toBeVisible();
  await expect(page.getByText("Clay stock brick").first()).toBeVisible();
  await expect(page.getByText("quoted").first()).toBeVisible();
});
