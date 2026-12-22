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

test("management runs a dry retention and sees the breach register", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("mgmt@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("mgmt");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "POPIA retention" })).toBeVisible();
  await page.getByRole("button", { name: "Run retention" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Dry run:" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Breach register" })).toBeVisible();
});

test("manager opens the verified review moderation queue", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/reviews");
  await expect(page.getByRole("heading", { name: "Verified reviews" })).toBeVisible();
  await expect(page.getByText("Only customers with a delivered or closed order can review a product.")).toBeVisible();
});

test("manager opens the self-service return queue", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/returns");
  await expect(page.getByRole("heading", { name: "Self-service returns" })).toBeVisible();
  await expect(page.getByText("Customers request a return or exchange after delivery.")).toBeVisible();
});

test("a wrong authenticator code is rejected", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByLabel("Authenticator code").fill("000000");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await expect(page).toHaveURL(/\/login\?error=2fa/);
  await expect(page.getByRole("alert")).toContainText("current six-digit authenticator code");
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

test("supplier content is submitted and then moderated", async ({ page }) => {
  const headline = `Delivery update ${Date.now()}`;
  await page.goto("/login");
  await page.getByLabel("Work email").fill("agent@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("agent");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/suppliers");
  await page.getByLabel("Supplier").selectOption("sup_bm_1");
  await page.getByLabel("Headline").fill(headline);
  await page.getByLabel("Body").fill("Orders placed before 11:00 are delivered on the next working day.");
  await page.getByRole("button", { name: "Submit for moderation" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Supplier action saved" })).toBeVisible();

  await page.goto("/logout");
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/suppliers");
  const row = page.locator("tr", { hasText: headline });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Supplier action saved" })).toBeVisible();
});

test("manager edits a product spec and uploads a datasheet", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await expect(page).toHaveURL("http://127.0.0.1:4322/");

  await page.goto("/catalogue?q=brick");
  await expect(page.getByRole("heading", { name: "Products and specs" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Clay stock brick" }).first()).toBeVisible();

  const card = page
    .locator("section.card")
    .filter({ has: page.locator('input[name="specLabel"]') })
    .filter({ hasText: "Clay stock brick" })
    .first();
  await card.locator('input[name="specLabel"]').first().fill("Format");
  await card.locator('input[name="specValue"]').first().fill("222 x 106 x 73 mm");
  await card.getByRole("button", { name: "Save specs" }).click();
  await expect(page.getByText("Specs saved.")).toBeVisible();

  await card.locator('input[type="file"]').setInputFiles({
    name: "brick.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test datasheet"),
  });
  await card.getByRole("button", { name: "Upload datasheet" }).click();
  await expect(page.getByText("Datasheet stored in R2.")).toBeVisible();
  await expect(card.getByText("Datasheet stored", { exact: true })).toBeVisible();
});

test("management opens the loyalty voucher desk", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("mgmt@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("mgmt");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/loyalty");
  await expect(page.getByRole("heading", { name: "Loyalty points and vouchers" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Issue a campaign voucher" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Top loyalty balances" })).toBeVisible();
});

test("manager publishes a case study only after consent and withdraws it", async ({ page }) => {
  const title = `E2E kitchen ${Date.now()}`;
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/case-studies");
  await expect(page.getByRole("heading", { name: "Case studies and owner consent" })).toBeVisible();

  await page.getByLabel("Project title").fill(title);
  await page.getByLabel("Owner name").fill("E2E Owner");
  await page.getByLabel("Location").fill("Durban");
  await page.getByLabel("Summary").fill("A complete kitchen replacement delivered as one managed project.");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("status")).toContainText("Draft case study created");

  let row = page.locator("li", { hasText: title });
  await expect(row.getByText("Consent: pending")).toBeVisible();
  await row.getByLabel("Consent reference").fill(`CONSENT-E2E-${Date.now()}`);
  await row.getByRole("button", { name: "Record consent" }).click();
  await expect(page.getByRole("status")).toContainText("Consent recorded");

  row = page.locator("li", { hasText: title });
  await row.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("status")).toContainText("Case study published");

  await page.goto("http://127.0.0.1:4321/case-studies");
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await expect(page.getByText("Published with the owner’s recorded consent.")).toBeVisible();

  await page.goto("http://127.0.0.1:4322/case-studies");
  row = page.locator("li", { hasText: title });
  await row.getByRole("button", { name: "Withdraw consent" }).click();
  await expect(page.getByRole("status")).toContainText("Consent withdrawn");

  await page.goto("http://127.0.0.1:4321/case-studies");
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
});

test("management opens the legal CMS and sees every policy version", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("mgmt@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("mgmt");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/legal");
  await expect(page.getByRole("heading", { name: "Legal and policy pages" })).toBeVisible();
  await expect(page.locator('select[name="slug"] option')).toHaveCount(15);
  await expect(page.getByText("Sections JSON")).toBeVisible();
  await expect(page.getByText("Attorney review reference", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Versions" })).toBeVisible();
  await expect(page.getByText("published v1").first()).toBeVisible();
});

test("manager opens the support queue and sees ticket detail", async ({ page, request }) => {
  const created = await request.post("http://127.0.0.1:8787/v1/support/tickets", {
    data: {
      fullName: "Console Queue Customer",
      email: `queue+${Date.now()}@example.com`,
      subject: "Queue visibility check",
      message: "Please confirm the support queue can see this ticket.",
      category: "order",
    },
  });
  expect(created.status()).toBe(201);

  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/support");
  await expect(page.getByRole("heading", { name: "Support queue" })).toBeVisible();
  await page.getByText("Queue visibility check").first().click();
  await expect(page.getByRole("heading", { name: "Queue visibility check" })).toBeVisible();
  await expect(page.getByText("Please confirm the support queue can see this ticket.")).toBeVisible();
  await page.getByLabel("Reply").fill("The queue can see the ticket and the conversation.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Reply added" })).toBeVisible();
  await expect(page.getByText("The queue can see the ticket and the conversation.")).toBeVisible();
});

test("manager opens analytics with funnel and forecast", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await page.goto("/analytics");
  await expect(page.locator("#main").getByRole("heading", { name: "Analytics and forecast" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Conversion funnel" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Next 7 days" })).toBeVisible();
  await expect(page.getByText("Least-squares trend on daily orders and value.")).toBeVisible();
  await page.getByRole("link", { name: "7 days" }).click();
  await expect(page.getByRole("link", { name: "7 days" })).toHaveAttribute("aria-current", "page");
});
