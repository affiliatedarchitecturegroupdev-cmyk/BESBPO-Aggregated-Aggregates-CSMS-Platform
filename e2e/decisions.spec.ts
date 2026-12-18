import { expect, test } from "@playwright/test";
import { signSession } from "../packages/shared/src/auth.ts";

const api = "http://127.0.0.1:8787";
const orderRef = "AA-20261218-TEST1";

test("approved decision names the order and links to it", async ({ page }) => {
  await page.goto(`/checkout/decision/approved?order=${orderRef}`);
  await expect(page.getByRole("heading", { name: "Credit approved" })).toBeVisible();
  await expect(page.getByText(`Order reference: ${orderRef}`)).toBeVisible();
  await expect(page.getByRole("link", { name: "View your order" })).toHaveAttribute("href", `/orders/${orderRef}`);
});

test("pending decision explains the profile reason without exposing account data", async ({ page }) => {
  await page.goto(`/checkout/decision/pending?order=${orderRef}&reason=mobile`);
  await expect(page.getByRole("heading", { name: "Your credit check is still open" })).toBeVisible();
  await expect(page.getByText(/mobile number did not match/i)).toBeVisible();
  await expect(page.getByRole("link", { name: "Check again" })).toHaveAttribute("href", `/checkout/offers?order=${orderRef}&check=1`);
  await expect(page.locator("body")).not.toContainText(/@/);
});

test("declined decision is a dead end with support, not a retry loop", async ({ page }) => {
  await page.goto(`/checkout/decision/declined?order=${orderRef}`);
  await expect(page.getByRole("heading", { name: "Nedbank could not approve this application" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Contact support" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Try the credit step again" })).toHaveCount(0);
});

test("error decision keeps the order and the support reference", async ({ page }) => {
  await page.goto(`/checkout/decision/error?order=${orderRef}&ref=ERR-TEST1234`);
  await expect(page.getByRole("heading", { name: "Something went wrong after checkout" })).toBeVisible();
  await expect(page.getByText(/ERR-TEST1234/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Try the credit step again" })).toHaveAttribute("href", `/checkout/offers?order=${orderRef}`);
});

test("an unknown decision state falls back to the 404 page", async ({ page }) => {
  const response = await page.goto("/checkout/decision/not-a-state");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "That page is not here" })).toBeVisible();
});

test("mock lender scenarios are reachable and persist the declined state", async ({ request }) => {
  const token = await signSession(
    { sub: "cust_e2e", role: "customer", email: "customer@example.com", name: "E2E Customer" },
    "dev-only-change-me",
  );
  const auth = { authorization: `Bearer ${token}` };
  try {
    const scenario = await request.post(`${api}/v1/dev/lender-scenario`, { data: { scenario: "decline" } });
    expect(scenario.status()).toBe(200);

    const quote = await request.post(`${api}/v1/quotes`, {
      headers: auth,
      data: { lines: [{ productId: "tile", quantity: 200, labourInLoan: true }] },
    });
    expect(quote.status()).toBe(201);
    const quoteBody = (await quote.json()) as { id: string };

    const order = await request.post(`${api}/v1/orders`, {
      headers: auth,
      data: {
        quoteId: quoteBody.id,
        address: { line1: "12 Main Road", town: "Durban", province: "KZN" },
        customer: { email: "customer@example.com", name: "E2E Customer" },
      },
    });
    expect(order.status()).toBe(201);
    const orderBody = (await order.json()) as { orderRef: string };

    expect((await request.post(`${api}/v1/loans/${orderBody.orderRef}/start`, { headers: auth })).status()).toBe(200);
    expect((await request.get(`${api}/v1/loans/${orderBody.orderRef}/bank-status`, { headers: auth })).status()).toBe(200);
    const offers = await request.get(`${api}/v1/loans/${orderBody.orderRef}/offers`, { headers: auth });
    expect(offers.status()).toBe(409);
    expect((await offers.json()).error.code).toBe("credit_declined");

    const detail = await request.get(`${api}/v1/orders/${orderBody.orderRef}`, { headers: auth });
    const detailBody = (await detail.json()) as { order: { state: string }; loan: { state: string } };
    expect(detailBody.order.state).toBe("credit_declined");
    expect(detailBody.loan.state).toBe("declined");
  } finally {
    await request.post(`${api}/v1/dev/lender-scenario`, { data: { scenario: "approve" } });
  }
});
