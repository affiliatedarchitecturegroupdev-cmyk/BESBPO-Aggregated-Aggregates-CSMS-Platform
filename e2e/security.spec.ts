import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:8787";
const consoleApp = "http://127.0.0.1:4322";

test("customer pages send the security header set", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  const headers = response?.headers() ?? {};
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("the API sends headers and rejects cross-site writes", async ({ request }) => {
  const health = await request.get(`${api}/health`);
  expect(health.headers()["x-content-type-options"]).toBe("nosniff");
  expect(health.headers()["content-security-policy"]).toContain("default-src 'none'");

  const blocked = await request.post(`${api}/v1/quotes/price`, {
    data: { lines: [{ productId: "tile", quantity: 1, labourInLoan: false }] },
    headers: { origin: "https://evil.example" },
  });
  expect(blocked.status()).toBe(403);
  expect((await blocked.json()).error.code).toBe("forbidden");
});

test("the console rejects cross-site writes before the session guard", async ({ page }) => {
  await page.goto(`${consoleApp}/login`);
  await page.getByLabel("Work email").fill("manager@aggregated.besbpo.co.za");
  await page.getByLabel("Role").selectOption("manager");
  await page.getByRole("button", { name: "Enter the console" }).click();
  await expect(page).toHaveURL(`${consoleApp}/`);

  const blocked = await page.request.post(`${consoleApp}/api/settings`, {
    form: { key: "audit.retention_days", value: "365" },
    headers: { origin: "https://evil.example" },
    maxRedirects: 0,
  });
  expect(blocked.status()).toBe(403);
  expect(await blocked.text()).toContain("Request rejected");
});
