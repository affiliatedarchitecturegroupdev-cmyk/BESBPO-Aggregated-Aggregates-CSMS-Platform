import type { APIRoute } from "astro";
import { readCart, writeCart } from "../../../lib/cart.ts";
import { field } from "../../../lib/http.ts";
import { bundleLines } from "../../../lib/recipes.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const bundleId = field(form, "bundleId", 60);
  const lines = bundleLines(bundleId);
  if (lines.length === 0) return new Response("bundle has no addable items yet", { status: 400 });
  const cart = readCart(cookies);
  for (const line of lines) {
    const existing = cart.find((item) => item.productId === line.productId);
    if (existing) existing.quantity += line.quantity;
    else cart.push({ productId: line.productId, quantity: line.quantity, labourInLoan: line.labourInLoan });
  }
  writeCart(cookies, cart);
  return redirect("/cart", 303);
};
