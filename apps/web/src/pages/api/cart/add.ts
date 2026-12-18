import type { APIRoute } from "astro";
import { readCart, writeCart } from "../../../lib/cart.ts";
import { backTo, field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const productId = field(form, "productId", 80);
  if (!productId) return new Response("productId is required", { status: 400 });
  const quantity = Math.min(Math.max(Number(form.get("quantity") ?? 1) || 1, 1), 10_000);
  const labourInLoan = form.get("labour") === "1";

  const lines = readCart(cookies);
  const existing = lines.find((line) => line.productId === productId);
  if (existing) {
    existing.quantity = Math.min(existing.quantity + quantity, 10_000);
    existing.labourInLoan = labourInLoan;
  } else {
    lines.push({ productId, quantity, labourInLoan });
  }
  writeCart(cookies, lines);
  return redirect(backTo(request, "/cart"), 303);
};
