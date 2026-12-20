import { expect, test } from "@playwright/test";
import { signSession } from "../packages/shared/src/auth.ts";

const api = "http://127.0.0.1:8787";

test("a supplier applies, signs, verifies the bank and waits for activation", async ({ page, request }) => {
  const suffix = Date.now();
  const legalName = `E2E Supplier ${suffix}`;

  await page.goto("/suppliers/apply");
  await expect(page.getByRole("heading", { name: "Become an official supplier" })).toBeVisible();
  await page.getByLabel("Registered legal name").fill(legalName);
  await page.getByLabel("Company registration number").fill("2026/123456/07");
  await page.getByLabel("Contact person").fill("E2E Supplier Contact");
  await page.getByLabel("Contact email").fill(`supplier+${suffix}@example.com`);
  await page.getByLabel("Mobile number").fill("0820000000");
  await page.getByLabel("Order channel").selectOption("email");
  await page.getByRole("button", { name: "Start the application" }).click();

  await expect(page).toHaveURL(/\/suppliers\/onboarding\/[a-f0-9]+/);
  await expect(page.getByRole("heading", { name: legalName })).toBeVisible();
  await expect(page.getByRole("heading", { name: "1. Supplier agreement" })).toBeVisible();

  await page.getByLabel("Type your full name to sign").fill("E2E Supplier Contact");
  await page.getByLabel(/I accept supplier-agreement-v1/).check();
  await page.getByRole("button", { name: "Sign the agreement" }).click();
  await expect(page.getByText(/Agreement signed. Next, submit your bank details./)).toBeVisible();

  await page.getByLabel("Bank", { exact: true }).fill("Nedbank");
  await page.getByLabel("Account number").fill("1234567890");
  await page.getByLabel("Branch code").fill("198765");
  await page.getByLabel("Account type").selectOption("cheque");
  await page.getByLabel("Bank confirmation reference").fill("BANK-LETTER-E2E");
  await page.getByRole("button", { name: "Submit bank details" }).click();
  await expect(page.getByText(/Bank details submitted. AA will verify them/)).toBeVisible();
  await expect(page.getByText(/ending 7890/)).toBeVisible();

  const managerToken = await signSession(
    { sub: "staff_manager", role: "manager", email: "manager@aggregated.besbpo.co.za", amr: ["pwd", "totp"] },
    "dev-only-change-me",
  );
  const auth = { authorization: `Bearer ${managerToken}` };
  const list = await request.get(`${api}/v1/admin/supplier-applications`, { headers: auth });
  expect(list.status()).toBe(200);
  const application = ((await list.json()) as { items: { id: string; legalName: string }[] }).items.find(
    (item) => item.legalName === legalName,
  );
  if (!application) throw new Error("application must appear in the admin queue");

  expect(
    (
      await request.post(`${api}/v1/admin/supplier-applications/${application.id}/bank-verification`, {
        headers: auth,
        data: { decision: "verify", reference: "NED-E2E-CHECK" },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.post(`${api}/v1/admin/supplier-applications/${application.id}/review`, {
        headers: auth,
        data: { decision: "approve" },
      })
    ).status(),
  ).toBe(200);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  await expect(page.getByText(/Nothing goes live until AA activates the supplier page/)).toBeVisible();
});
