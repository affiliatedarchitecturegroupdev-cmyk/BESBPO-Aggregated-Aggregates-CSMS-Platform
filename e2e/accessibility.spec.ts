import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { signSession } from "../packages/shared/src/auth.ts";

const audit = async (page: Page) => {
  await page.locator("h1").first().waitFor();
  await page.waitForLoadState("networkidle");
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const serious = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
  expect(
    serious.map((violation) => ({ id: violation.id, help: violation.help, nodes: violation.nodes.map((node) => node.target) })),
    "axe found serious or critical accessibility violations",
  ).toEqual([]);
};

test("home has no serious axe violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Shop on credit, powered by Nedbank" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Best sellers" })).toBeVisible();
  await expect(page.getByText(/^Image:/)).toHaveCount(0);
  await audit(page);
});

test("projects has no serious axe violations", async ({ page }) => {
  await page.goto("/projects");
  await audit(page);
});

test("search has no serious axe violations", async ({ page }) => {
  await page.goto("/search");
  await audit(page);
});

test("templates has no serious axe violations", async ({ page }) => {
  await page.goto("/templates");
  await audit(page);
});

test("coverage has no serious axe violations", async ({ page }) => {
  await page.goto("/coverage");
  await audit(page);
});

test("support has no serious axe violations", async ({ page }) => {
  await page.goto("/support");
  await audit(page);
});

test("rewards has no serious axe violations", async ({ page }) => {
  await page.goto("/rewards");
  await audit(page);
});

test("terms has no serious axe violations", async ({ page }) => {
  await page.goto("/terms-and-conditions");
  await audit(page);
});

test("empty cart has no serious axe violations", async ({ page }) => {
  await page.goto("/cart");
  await audit(page);
});

test("checkout has no serious axe violations", async ({ page }) => {
  await page.goto("/projects");
  await page.locator("#b-roof button").click();
  await expect(page).toHaveURL(/\/cart/);
  await page.goto("/checkout");
  await audit(page);
});

test("console login has no serious axe violations", async ({ page }) => {
  await page.goto("http://127.0.0.1:4322/login");
  await audit(page);
});

test("product specs dialog has no serious axe violations", async ({ page }) => {
  await page.goto("/?p=tile");
  await expect(page.getByRole("dialog", { name: /Floor tile/ })).toBeVisible();
  await audit(page);
});

test("the skip link is first in focus order and moves focus to main", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("primary controls meet the 44 px target", async ({ page }) => {
  await page.goto("/");
  const undersized = await page.evaluate(() =>
    Array.from(document.querySelectorAll("a.btn, button, .field, .chip-action, header a"))
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          label: element.getAttribute("aria-label") ?? element.textContent?.trim().slice(0, 40) ?? element.tagName,
          height: rect.height,
        };
      })
      .filter((item) => item.height > 0 && item.height < 44),
  );
  expect(undersized).toEqual([]);
});

test("reduced motion removes transitions", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => ({
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    duration: getComputedStyle(document.querySelector("button") as Element).transitionDuration,
  }));
  expect(result.reduced).toBe(true);
  expect(result.duration).toBe("0s");
});

test("recently viewed is populated from the customer cookie", async ({ page }) => {
  await page.goto("/?p=tile");
  await expect(page.getByRole("dialog", { name: /Floor tile/ })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Recently viewed" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Floor tile 600 x 600" }).first()).toBeVisible();
});

test("an uploaded product image loads through the API with the storefront CSP", async ({ page, request }) => {
  const token = await signSession(
    { sub: "staff_manager", role: "manager", email: "manager@example.com", amr: ["pwd", "totp"] },
    "dev-only-change-me",
  );
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0ZkAAAAASUVORK5CYII=", "base64");
  const upload = await request.post("http://127.0.0.1:8787/v1/catalogue/products/fascia/image", {
    headers: { authorization: `Bearer ${token}` },
    multipart: { image: { name: "fascia.png", mimeType: "image/png", buffer: png } },
  });
  expect(upload.status()).toBe(201);

  await page.goto("/search?q=Fascia");
  const image = page.getByRole("img", { name: "Fascia board 3.6 m" }).first();
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test("official supplier page has no serious axe violations", async ({ page }) => {
  await page.goto("/suppliers/sample-building-materials");
  await expect(page.getByRole("heading", { name: "Sample Building Materials", exact: true })).toBeVisible();
  await audit(page);
});
