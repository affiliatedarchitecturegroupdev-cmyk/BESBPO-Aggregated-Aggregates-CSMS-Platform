import { expect, test } from "@playwright/test";

test("the storefront publishes an installable manifest and icons", async ({ page, request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.status()).toBe(200);
  const body = (await manifest.json()) as {
    name: string;
    display: string;
    start_url: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(body.name).toContain("Aggregated Aggregates");
  expect(body.display).toBe("standalone");
  expect(body.start_url).toBe("/?utm_source=pwa");
  expect(body.icons.some((icon) => icon.sizes === "192x192" && icon.purpose === "any")).toBe(true);
  expect(body.icons.some((icon) => icon.purpose === "maskable")).toBe(true);

  const icon = await request.get("/icons/icon-192.png");
  expect(icon.status()).toBe(200);
  expect(icon.headers()["content-type"] ?? "").toContain("image/png");

  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#1c1b1a");
});

test("the offline page stays available and the service worker takes control", async ({ page, context }) => {
  await page.goto("/offline");
  await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  try {
    await page.goto("/offline");
    await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
