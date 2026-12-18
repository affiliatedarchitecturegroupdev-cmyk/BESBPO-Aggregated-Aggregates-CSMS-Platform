import { expect, test } from "@playwright/test";

const codes = [400, 401, 403, 404, 405, 408, 409, 410, 429, 500, 502, 503, 504];

for (const code of codes) {
  test(`status page ${code} carries a reference and a support route`, async ({ page }) => {
    const reference = `ERR-TEST${code}`;
    const response = await page.goto(`/status/${code}?ref=${reference}`);
    expect(response?.status()).toBe(code);
    await expect(page.getByText(`Reference ${code}`)).toBeVisible();
    await expect(page.getByText(new RegExp(reference))).toBeVisible();
    await expect(page.getByRole("link", { name: "Contact support" })).toHaveAttribute("href", new RegExp(reference));
    await expect(page.locator("body")).not.toContainText(/at .*\.(ts|js):\d+/);
  });
}

test("maintenance page returns 503 with a retry window", async ({ page }) => {
  const response = await page.goto("/maintenance");
  expect(response?.status()).toBe(503);
  expect(response?.headers()["retry-after"]).toBe("3600");
  await expect(page.getByRole("heading", { name: "Scheduled maintenance" })).toBeVisible();
});

test("unknown routes use the shared 404 page", async ({ page }) => {
  const response = await page.goto("/this-route-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "That page is not here" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Find an order" })).toBeVisible();
});
