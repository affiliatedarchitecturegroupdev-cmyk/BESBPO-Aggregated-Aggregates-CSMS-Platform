import type { APIRoute } from "astro";
import { readCart, writeCart } from "../../../lib/cart.ts";
import { backTo, field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const productId = field(form, "productId", 80);
  const quantity = Number(form.get("quantity") ?? 0);
  const lines = readCart(cookies)
    .map((line) => (line.productId === productId ? { ...line, quantity: Math.min(Math.max(quantity, 0), 10_000) } : line))
    .filter((line) => line.quantity > 0);
  writeCart(cookies, lines);
  return redirect(backTo(request, "/cart"), 303);
};
