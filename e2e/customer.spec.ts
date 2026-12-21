import { expect, test } from "@playwright/test";
import { customerIdForEmail, signSession } from "../packages/shared/src/auth.ts";

const api = "http://127.0.0.1:8787";

async function createQuotedOrder(request: import("@playwright/test").APIRequestContext, suffix: string) {
  const email = `e2e+${suffix}@example.com`;
  const token = await signSession(
    { sub: await customerIdForEmail(email), role: "customer", email, name: "E2E Customer" },
    "dev-only-change-me",
  );
  const auth = { authorization: `Bearer ${token}` };
  const quote = await request.post(`${api}/v1/quotes`, {
    headers: auth,
    data: { lines: [{ productId: "ibr", quantity: 60, labourInLoan: true }] },
  });
  expect(quote.status()).toBe(201);
  const quoteId = ((await quote.json()) as { id: string }).id;
  const order = await request.post(`${api}/v1/orders`, {
    headers: auth,
    data: {
      quoteId,
      address: { line1: "12 Test Road", suburb: "Umhlanga", town: "Durban", province: "KwaZulu-Natal", postalCode: "4319" },
      customer: { email, name: "E2E Customer", mobile: "0820000000" },
      deliveryMethod: "delivery",
    },
  });
  expect(order.status()).toBe(201);
  const created = (await order.json()) as { orderRef: string; totalCents: number };
  return { ...created, token, email };
}

test("home shows other ways to shop with safe external links", async ({ page }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "Other ways to shop with us" });
  await expect(section).toBeVisible();
  await expect(section.getByText("Cash on Delivery")).toBeVisible();
  await expect(section.getByText("Escrow payments")).toBeVisible();
  await expect(section.getByText("Direct Desk")).toBeVisible();
  await expect(section.getByText("Core storefront")).toBeVisible();
  await expect(section.getByRole("link", { name: "Visit ↗" })).toHaveCount(4);

  const links = await section.locator("a").evaluateAll((anchors) =>
    anchors.map((anchor) => ({
      href: anchor.getAttribute("href"),
      target: anchor.getAttribute("target"),
      rel: anchor.getAttribute("rel")?.split(/\s+/) ?? [],
    })),
  );
  expect(links.map((link) => link.href)).toEqual([
    "https://cod.aggregated.besbpo.co.za",
    "https://escrow.aggregated.besbpo.co.za",
    "https://direct.aggregated.besbpo.co.za",
    "https://aaggregates.store",
  ]);
  expect(links.filter((link) => link.target !== "_blank" || !link.rel.includes("noopener"))).toEqual([]);
});

test("language switch persists isiZulu and Afrikaans across pages", async ({ page }) => {
  await page.goto("/");
  await page.locator("#lang").selectOption("zu");
  await page.getByRole("button", { name: "Set", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "zu");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Thenga ngesikweletu");
  await expect(page.getByRole("link", { name: "Inqola" }).first()).toBeVisible();

  await page.goto("/cart");
  await expect(page.locator("html")).toHaveAttribute("lang", "zu");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Inqola yephrojekthi");

  await page.goto("/status/404?ref=ERR-ZU-TEST");
  await expect(page.getByRole("heading", { name: "Lelo khasi alikho lapha" })).toBeVisible();

  await page.goto("/terms-and-conditions");
  await expect(page.getByRole("note")).toContainText("Lolu culo lomthetho lubopha ngesiNgisi");

  await page.goto("/cart");
  await page.locator("#lang").selectOption("af");
  await page.getByRole("button", { name: "Setha", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "af");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jou projekmandjie");
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "af");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Koop op krediet");
});

test("assistant answers, hands off to WhatsApp, and sits above the phone nav", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Ask the shopping assistant" });
  const nav = page.getByRole("navigation", { name: "Primary" });
  const bubble = await toggle.boundingBox();
  const bottomNav = await nav.boundingBox();
  if (!bubble || !bottomNav) throw new Error("assistant bubble and bottom navigation must render");
  expect(bubble.y + bubble.height).toBeLessThanOrEqual(bottomNav.y);

  await toggle.click();
  const panel = page.getByRole("dialog", { name: "Shopping assistant" });
  await expect(panel).toBeVisible();
  await expect(panel.getByText(/I can suggest a project template/)).toBeVisible();

  await panel.getByLabel("Message").fill("40 m2 paving");
  await panel.getByRole("button", { name: "Send" }).click();
  await expect(panel.getByText(/Paving template sizes pavers/)).toBeVisible();

  await panel.getByRole("button", { name: "Talk to a person" }).click();
  await expect(panel.getByText(/Connecting you to the sales desk/)).toBeVisible();
  const whatsapp = panel.getByRole("link", { name: "Continue on WhatsApp" });
  await expect(whatsapp).toHaveAttribute("href", /wa\.me\/27683676276/);

  await panel.getByLabel("Message").fill("Please call me");
  await panel.getByRole("button", { name: "Send" }).click();
  await expect(whatsapp).toHaveAttribute("href", /text=Please%20call%20me/);

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("a shopper filters by brand and compares products side by side", async ({ page }) => {
  await page.goto("/brands");
  await expect(page.getByRole("heading", { name: "Shop by brand" })).toBeVisible();
  await page.getByRole("link", { name: /TileWorks/ }).click();
  await expect(page).toHaveURL(/brand=TileWorks/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("TileWorks");
  await expect(page.getByRole("combobox", { name: "Brand" })).toHaveValue("TileWorks");

  await page.getByRole("button", { name: "Compare" }).first().click();
  await page.getByRole("button", { name: "Compare" }).nth(1).click();
  await page.goto("/compare");
  await expect(page.getByRole("heading", { name: "Compare products" })).toBeVisible();
  await expect(page.getByRole("columnheader")).toHaveCount(3);
  await expect(page.getByRole("rowheader", { name: "Brand" })).toBeVisible();
  await expect(page.getByText("TileWorks").first()).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).first().click();
  await expect(page.getByRole("columnheader")).toHaveCount(2);
});

test("an approved sponsored card appears on the home feed and hides when paused", async ({ page, request }) => {
  const managerToken = await signSession(
    { sub: "staff_manager", role: "manager", email: "manager@aggregated.besbpo.co.za", amr: ["pwd", "totp"] },
    "dev-only-change-me",
  );
  const auth = { authorization: `Bearer ${managerToken}` };
  const title = `E2E roof special ${Date.now()}`;
  const created = await request.post(`${api}/v1/admin/sponsored-cards`, {
    headers: auth,
    data: {
      title,
      body: "Approved supplier promotion for the E2E journey.",
      targetUrl: "https://aggregated.besbpo.co.za/roofing",
      placement: "home",
      productId: "ibr",
    },
  });
  expect(created.status()).toBe(201);
  const card = (await created.json()) as { id: string };

  await page.goto("/");
  await expect(page.getByText(title)).toHaveCount(0);

  expect(
    (await request.post(`${api}/v1/admin/sponsored-cards/${card.id}/moderate`, { headers: auth, data: { decision: "approve" } })).status(),
  ).toBe(200);
  await page.goto("/");
  const section = page.getByRole("region", { name: "Sponsored" });
  await expect(section.getByText(title)).toBeVisible();
  await expect(section.getByRole("link", { name: "Visit ↗" })).toHaveAttribute("rel", /sponsored/);

  expect(
    (await request.post(`${api}/v1/admin/sponsored-cards/${card.id}/moderate`, { headers: auth, data: { decision: "pause" } })).status(),
  ).toBe(200);
  await page.goto("/");
  await expect(page.getByText(title)).toHaveCount(0);
});

test("a customer cancels a quoted order from the order page", async ({ page, request }) => {
  const order = await createQuotedOrder(request, `cancel-${Date.now()}`);
  await page.context().addCookies([{ name: "csms_session", value: order.token, url: "http://127.0.0.1:4321" }]);
  await page.goto(`/orders/${order.orderRef}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(order.orderRef);
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByText("The order is cancelled. A consultant will confirm any supplier charges before any refund.")).toBeVisible();
  await expect(page.getByText("Cancelled", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
});

test("a guest finds an order with the reference and matching contact", async ({ page, request }) => {
  const order = await createQuotedOrder(request, `lookup-${Date.now()}`);
  await page.goto("/orders/lookup");
  await page.getByLabel("Order reference").fill(order.orderRef);
  await page.getByLabel("Email or mobile").fill(order.email);
  await page.getByRole("button", { name: "Open the order" }).click();
  await expect(page.getByRole("heading", { name: "Quoted" })).toBeVisible();
  await expect(page.getByText(order.orderRef)).toBeVisible();
  await expect(page.getByText("Financed total")).toHaveCount(0);

  await page.goto("/orders/lookup");
  await page.getByLabel("Order reference").fill(order.orderRef);
  await page.getByLabel("Email or mobile").fill("wrong@example.com");
  await page.getByRole("button", { name: "Open the order" }).click();
  await expect(page.getByText("No order matches that reference and contact. Check both and try again.")).toBeVisible();
});

test("a shopper opts in to one basket reminder", async ({ page }) => {
  await page.goto("/projects");
  await page.locator("#b-roof button").click();
  await expect(page).toHaveURL(/\/cart/);
  await page.getByLabel("Email address").fill(`reminder-${Date.now()}@example.com`);
  await page.getByLabel("I agree to one basket reminder email. I can unsubscribe at any time.").check();
  await page.getByRole("button", { name: "Send one reminder" }).click();
  await expect(page.getByText("Reminder saved. We will email you once in about two hours.")).toBeVisible();
});

test("finance prepares a supplier payment and a different manager approves it", async ({ page, request }) => {
  const order = await createQuotedOrder(request, `pay-${Date.now()}`);
  const customerAuth = { authorization: `Bearer ${order.token}` };
  expect((await request.post(`${api}/v1/loans/${order.orderRef}/start`, { headers: customerAuth })).status()).toBe(200);
  expect((await request.get(`${api}/v1/loans/${order.orderRef}/bank-status`, { headers: customerAuth })).status()).toBe(200);
  const offersResponse = await request.get(`${api}/v1/loans/${order.orderRef}/offers`, { headers: customerAuth });
  expect(offersResponse.status()).toBe(200);
  const offers = (await offersResponse.json()) as {
    offers: { offerId: string }[];
    terms: { months: number }[];
  };
  expect(
    (
      await request.post(`${api}/v1/loans/${order.orderRef}/accept`, {
        headers: customerAuth,
        data: { offerId: offers.offers[0]?.offerId, termMonths: 48, insuranceAccepted: true },
      })
    ).status(),
  ).toBe(200);

  const managerToken = await signSession(
    { sub: "staff_manager", role: "manager", email: "manager@aggregated.besbpo.co.za", amr: ["pwd", "totp"] },
    "dev-only-change-me",
  );
  const financeToken = await signSession(
    { sub: "staff_finance", role: "finance", email: "finance@aggregated.besbpo.co.za", amr: ["pwd", "totp"] },
    "dev-only-change-me",
  );
  const managerAuth = { authorization: `Bearer ${managerToken}` };
  expect(
    (
      await request.post(`${api}/v1/admin/orders/${order.orderRef}/funds-received`, {
        headers: managerAuth,
        data: { amountCents: order.totalCents, bankReference: "E2E-SUPPLIER-PAY" },
      })
    ).status(),
  ).toBe(200);
  const supplierOrder = await request.post(`${api}/v1/admin/orders/${order.orderRef}/supplier-orders`, {
    headers: managerAuth,
    data: { supplierId: "sup_bm_1", amountCents: 250000 },
  });
  expect(supplierOrder.status()).toBe(201);
  const supplierOrderId = ((await supplierOrder.json()) as { id: string }).id;
  expect(
    (
      await request.post(`${api}/v1/admin/supplier-payments`, {
        headers: { authorization: `Bearer ${financeToken}` },
        data: { supplierOrderId, amountCents: 250000, dueBy: new Date(Date.now() + 3_600_000).toISOString() },
      })
    ).status(),
  ).toBe(201);

  await page.context().addCookies([{ name: "csms_session", value: managerToken, url: "http://127.0.0.1:4322" }]);
  await page.goto("http://127.0.0.1:4322/payments");
  const row = page.getByRole("row", { name: new RegExp(order.orderRef) });
  await expect(row).toBeVisible();
  await expect(row.getByText("awaiting approval")).toBeVisible();
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Payment approved.")).toBeVisible();
  await expect(row.getByText("approved")).toBeVisible();
});

test("templates show seven tiered plans and prototype quantities", async ({ page }) => {
  await page.goto("/templates");
  await expect(page.getByRole("heading", { name: "Project templates" })).toBeVisible();
  await expect(page.locator("article[id^='template-']")).toHaveCount(7);
  const roof = page.locator("article", { has: page.getByRole("heading", { name: "Roof replacement" }) });
  await expect(roof.getByText("Essential").first()).toBeVisible();
  await expect(roof.getByText("Recommended").first()).toBeVisible();
  await expect(roof.getByText("Optional").first()).toBeVisible();
  await roof.getByText(/Bill of materials/).click();
  await expect(roof.getByText("IBR roof sheet 0.5 mm x 6 m")).toBeVisible();
  await expect(roof.getByText("40 sheet").first()).toBeVisible();
});

test("customer finances a roofing bundle through to an order", async ({ page, request }) => {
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
  await expect(page.getByRole("heading", { name: "What happens next" })).toBeVisible();
  await expect(page.getByText("Credit approved by Nedbank")).toBeVisible();
  await expect(page.getByText("Funds reach Besbpo")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Updates" })).toBeVisible();
  await expect(page.getByText("Order confirmed")).toBeVisible();

  const orderRef = page.url().split("/").pop() ?? "";
  const managerToken = await signSession(
    { sub: "staff_manager", role: "manager", email: "manager@aggregated.besbpo.co.za", amr: ["pwd", "totp"] },
    "dev-only-change-me",
  );
  const auth = { authorization: `Bearer ${managerToken}` };
  const admin = await request.get(`${api}/v1/admin/orders/${orderRef}`, { headers: auth });
  expect(admin.status()).toBe(200);
  const adminBody = (await admin.json()) as { order: { id: string; total_cents: number } };
  expect(
    (
      await request.post(`${api}/v1/admin/orders/${adminBody.order.id}/funds-received`, {
        headers: auth,
        data: { amountCents: adminBody.order.total_cents, bankReference: "E2E-DELIVERY" },
      })
    ).status(),
  ).toBe(200);
  for (const to of ["suppliers_ordered", "in_delivery"]) {
    expect((await request.post(`${api}/v1/orders/${orderRef}/transition`, { headers: auth, data: { to } })).status()).toBe(200);
  }

  await page.reload();
  await expect(page.getByRole("heading", { name: "Delivery", exact: true })).toBeVisible();
  await expect(page.getByText("Besbpo delivery fleet")).toBeVisible();
  await page.getByRole("link", { name: "Report a delivery issue" }).click();
  await expect(page.getByRole("heading", { name: "Report a delivery issue" })).toBeVisible();
  await page.getByLabel("Damaged items").check();
  await page.getByLabel("Describe the issue").fill("Two roof sheets arrived bent and unusable.");
  await page.getByRole("button", { name: "Send to Besbpo" }).click();
  await expect(page).toHaveURL(/issue=1/);
  await expect(page.getByText("Damaged items")).toBeVisible();
  await expect(page.getByText("We are working on it")).toHaveCount(0);
  await expect(page.getByText("Open", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("Delivery issue logged")).toBeVisible();
});

test("a shopper saves a product and sees the theoretical credit wishlist check", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Save to wishlist" }).first().click();
  await expect(page).toHaveURL(/\/account\/wishlist/);
  await expect(page.getByRole("heading", { name: "Credit wishlist" })).toBeVisible();
  await expect(page.getByText("Wishlist total")).toBeVisible();
  await expect(page.getByText(/Theoretical check only/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove" }).first()).toBeVisible();
});

test("services show the turnkey flow, quote builder and demo project portal", async ({ page }) => {
  await page.goto("/services");
  await expect(page.getByRole("heading", { name: "Turnkey projects and services" })).toBeVisible();
  await expect(page.getByText("Brief and feasibility")).toBeVisible();
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page.getByText("Design and drawings")).toBeVisible();

  await page.goto("/services?tab=quote");
  await page.getByLabel("Materials estimate (R)").fill("100000");
  await page.getByRole("button", { name: "Get the range" }).click();
  await expect(page.getByText("R146 000.00")).toBeVisible();
  await expect(page.getByText("R177 000.00")).toBeVisible();
  await page.getByRole("button", { name: "Send to the sales team" }).click();
  await expect(page.getByText(/A sales agent will call/)).toBeVisible();
  await page.getByRole("button", { name: "Read the quotation" }).click();
  await expect(page.getByText("30 × IBR roof sheet 0.5 mm x 6 m")).toBeVisible();
  await page.getByRole("button", { name: "Add these lines to the PAC" }).click();
  await expect(page).toHaveURL(/\/cart/);
  await expect(page.getByText("IBR roof sheet 0.5 mm x 6 m").first()).toBeVisible();

  await page.goto("/services/project");
  await expect(page.getByText("A-1042", { exact: true })).toBeVisible();
  await expect(page.getByText("Garage, Durban")).toBeVisible();
  await expect(page.getByText("Supplier paid within 24h")).toBeVisible();
  await expect(page.getByText("R120 000.00")).toBeVisible();
  await expect(page.getByText("Bricks are on site. Walls start Monday.")).toBeVisible();
});

test("a customer verifies an email without a password", async ({ page }) => {
  await page.goto("/account");
  await page.getByLabel("Email").fill(`verify+${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Signed in as")).toBeVisible();
  await expect(page.getByText("Email not verified yet")).toBeVisible();

  await page.getByRole("button", { name: "Send verification link" }).click();
  await expect(page.getByText("Verification link created")).toBeVisible();
  await page.getByRole("link", { name: "Open the demo verification link" }).click();
  await expect(page.getByText("Email verified.")).toBeVisible();
  await expect(page.getByText("Email not verified yet")).toHaveCount(0);
});

test("maintenance plans subscribe, pause, resume and cancel", async ({ page }) => {
  await page.goto("/account");
  await page.getByLabel("Email").fill(`plans+${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Signed in as")).toBeVisible();
  await page.goto("/services/maintenance");
  const pool = page.locator("article", { has: page.getByRole("heading", { name: "Pool care" }) });
  await pool.getByRole("button", { name: "Subscribe" }).click();
  await expect(pool.getByText("Active")).toBeVisible();
  await pool.getByRole("button", { name: "Pause" }).click();
  await expect(pool.getByText("Paused")).toBeVisible();
  await pool.getByRole("button", { name: "Resume" }).click();
  await expect(pool.getByText("Active")).toBeVisible();
  await pool.getByRole("button", { name: "Cancel" }).click();
  await expect(pool.getByText("Cancelled")).toBeVisible();
});

test("small works posts a job, takes a bid and awards it", async ({ page }) => {
  await page.goto("/account");
  await page.getByLabel("Email").fill(`works+${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.goto("/services/small-works");
  await expect(page.getByText("Replace geyser")).toBeVisible();
  const jobTitle = `Repair boundary wall ${Date.now()}`;
  await page.getByLabel("Job", { exact: true }).fill(jobTitle);
  await page.getByLabel("Town", { exact: true }).fill("Durban");
  await page.getByLabel("Budget (R)", { exact: true }).fill("8000");
  await page.getByRole("button", { name: "Post a job" }).click();
  const job = page.locator("article", { has: page.getByRole("heading", { name: jobTitle }) });
  await expect(job).toBeVisible();
  await job.getByLabel("Installer name").fill("Wall Co");
  await job.getByLabel("Bid amount (R)").fill("7500");
  await job.getByLabel("Days on site").fill("2");
  await job.getByRole("button", { name: "Place a bid" }).click();
  await expect(job.getByText("Wall Co")).toBeVisible();
  await job.getByRole("button", { name: "Award this bid" }).click();
  await expect(job.getByText("Awarded").first()).toBeVisible();
});

test("official supplier pages show approved content and products", async ({ page }) => {
  await page.goto("/suppliers");
  await expect(page.getByRole("heading", { name: "Official suppliers" })).toBeVisible();
  await page.getByRole("link", { name: "Sample Building Materials" }).first().click();
  await expect(page.getByRole("heading", { name: "Sample Building Materials", exact: true })).toBeVisible();
  await expect(page.getByText("Supplier update")).toBeVisible();
  await expect(page.locator("section", { hasText: "Supplier update" }).locator("h2")).toBeVisible();
  await expect(
    page
      .locator("article")
      .filter({ has: page.getByRole("heading", { name: /IBR roof sheet/ }) })
      .first(),
  ).toBeVisible();
  await expect(page.getByText(/AA owns the order and the delivery promise/)).toBeVisible();
});

test("notifications page shows an empty state and requires a session", async ({ page }) => {
  await page.goto("/account/notifications");
  await expect(page).toHaveURL(/\/account$/);

  await page.getByLabel("Email").fill(`notify+${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Signed in as")).toBeVisible();
  await page.getByRole("link", { name: "Notifications" }).click();
  await expect(page.getByRole("heading", { name: "Notifications", level: 1 })).toBeVisible();
  await expect(page.getByText("Nothing here yet")).toBeVisible();
  await expect(page.getByText("All caught up")).toBeVisible();
});

test("cookie banner records essential-only consent and stays dismissed", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Cookies" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Essential only" }).click();
  await expect(page.getByRole("region", { name: "Cookies" })).toHaveCount(0);
  const cookie = (await context.cookies()).find((item) => item.name === "csms_consent");
  expect(cookie).toBeTruthy();
  expect(decodeURIComponent(cookie?.value ?? "")).toContain('"analytics":false');
  await page.reload();
  await expect(page.getByRole("region", { name: "Cookies" })).toHaveCount(0);
});

test("account profile saves details, exports data and deletes the account", async ({ page }) => {
  const email = `profile+${Date.now()}@example.com`;
  await page.goto("/account");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Name (optional)").fill("Profile Tester");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Signed in as")).toBeVisible();

  await page.getByRole("link", { name: "Profile and data" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Profile and data");

  await page.getByLabel("Full name").fill("Nomsa Dlamini");
  await page.getByLabel("Mobile number").fill("+27821234567");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  await page.getByLabel("Label (for example Home or Site)").fill("Site");
  await page.getByLabel("Street address").fill("14 Umgeni Road");
  await page.getByLabel("Town or city").fill("Durban");
  await page.getByLabel("Province").fill("KZN");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("14 Umgeni Road")).toBeVisible();
  await expect(page.getByText("This device")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download my data" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^popia-exp-.*\.json$/);

  await page.locator("summary", { hasText: "Delete my account" }).click();
  await page.getByLabel("I understand and want to delete my account.").check();
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByText("Your account was deleted.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
});

test("rewards page explains points to guests and shows a balance and referral code when signed in", async ({ page, context }) => {
  await page.goto("/rewards");
  await expect(page.getByRole("heading", { name: "Your reward balance" })).toBeVisible();
  await expect(page.getByText("Sign in to see your points and vouchers")).toBeVisible();

  const email = `e2e+loyalty-${Date.now()}@example.com`;
  const token = await signSession(
    { sub: await customerIdForEmail(email), role: "customer", email, name: "Loyalty Customer" },
    "dev-only-change-me",
  );
  await context.addCookies([
    { name: "csms_session", value: token, domain: "127.0.0.1", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  await page.goto("/rewards");
  await expect(page.getByText("0 points", { exact: true })).toBeVisible();
  await expect(page.locator("#referral")).toHaveValue(/\/c\/AA-[A-Z2-9]{6}$/);
  await expect(page.getByRole("heading", { name: "Your vouchers" })).toBeVisible();
});

test("responsible disclosure page and security.txt give a private reporting route", async ({ page }) => {
  await page.goto("/security");
  await expect(page.getByRole("heading", { name: "Responsible disclosure", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "security@aggregated.besbpo.co.za" })).toHaveAttribute(
    "href",
    "mailto:security@aggregated.besbpo.co.za",
  );
  const txt = await page.request.get("/.well-known/security.txt");
  expect(txt.ok()).toBeTruthy();
  expect(await txt.text()).toContain("Policy: https://credit.aggregated.besbpo.co.za/security");
});

test("customer sets and cancels a price alert", async ({ page }) => {
  const email = `alerts+${Date.now()}@example.com`;
  await page.goto("/account");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Name (optional)").fill("Alert Tester");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(email)).toBeVisible();

  await page.goto("/?p=cement#specs");
  await page.getByLabel(/Target card price/).fill("80");
  await page.getByRole("button", { name: "Alert me when the price drops" }).click();
  await expect(page.getByText("Price alert saved.")).toBeVisible();

  await page.goto("/account/price-alerts");
  await expect(page.getByRole("heading", { name: "Price alerts" })).toBeVisible();
  await expect(page.getByText("Cement 50 kg 42.5N")).toBeVisible();
  await page.getByRole("button", { name: "Cancel alert" }).click();
  await expect(page.getByText("Price alert cancelled.")).toBeVisible();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
});

test("legal index lists all fifteen policies and a policy page renders", async ({ page }) => {
  await page.goto("/legal");
  await expect(page.getByRole("heading", { name: "All policies" })).toBeVisible();
  const links = page.locator("main ul li a");
  await expect(links).toHaveCount(15);
  await page.getByRole("link", { name: "Returns and refunds policy" }).click();
  await expect(page.getByRole("heading", { name: "Returns and refunds policy", level: 1 })).toBeVisible();
  await expect(page.getByText("DRAFT: this document is a working summary")).toBeVisible();
  await page.goto("/cookie-preferences");
  await expect(page.getByRole("heading", { name: "Cookie preferences", level: 1 })).toBeVisible();
});

test("customer submits, tracks and replies to a support ticket", async ({ page }) => {
  const email = `support+${Date.now()}@example.com`;
  await page.goto("/support/new");
  await expect(page.getByRole("heading", { name: "Submit a support ticket" })).toBeVisible();
  await page.getByLabel("Your name").fill("E2E Supporter");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("What is this about?").selectOption("delivery");
  await page.getByLabel("Subject").fill("Delivery date has passed");
  await page.getByLabel("Tell us what happened").fill("The promised date was yesterday and nobody has contacted me.");
  await page.getByRole("button", { name: "Submit ticket" }).click();

  await expect(page).toHaveURL(/\/support\/SUP-\d{8}-[A-F0-9]{6}/);
  await expect(page.getByRole("status").filter({ hasText: "Ticket created" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delivery date has passed" })).toBeVisible();
  await expect(page.getByText("The promised date was yesterday and nobody has contacted me.")).toBeVisible();

  await page.getByLabel("Add a reply").fill("I can share the order number if you need it.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your reply was added" })).toBeVisible();
  await expect(page.getByText("I can share the order number if you need it.")).toBeVisible();
});

test("support centre, FAQ, help and complaints pages render", async ({ page }) => {
  await page.goto("/support");
  await expect(page.getByRole("heading", { name: "Support centre", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Submit a ticket/ })).toBeVisible();

  await page.goto("/faq");
  await expect(page.getByRole("heading", { name: "Frequently asked questions" })).toBeVisible();
  await page.getByText("How long does delivery take?").click();
  await expect(page.getByText(/In-stock items are delivered in 3 to 7 working days/)).toBeVisible();

  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "Help centre" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Return or cancel" })).toBeVisible();

  await page.goto("/complaints");
  await expect(page.getByRole("heading", { name: "Complaints and escalations" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit complaint" })).toBeVisible();
});
