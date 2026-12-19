import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { readCart, writeCart } from "../../../lib/cart.ts";
import { field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const quoteId = field(form, "quoteId", 80);
  if (!quoteId) return new Response("quoteId is required", { status: 400 });
  const quote = await api<{ parsed_lines_json: string | null }>(`/v1/services/quotes/${encodeURIComponent(quoteId)}`).catch(() => null);
  if (!quote?.parsed_lines_json) return redirect(`/services?tab=quote&quoteId=${encodeURIComponent(quoteId)}`, 303);
  let lines: { productId: string; quantity: number }[] = [];
  try {
    lines = JSON.parse(quote.parsed_lines_json);
  } catch {
    lines = [];
  }
  const cart = readCart(cookies);
  for (const line of lines) {
    if (!line.productId) continue;
    const existing = cart.find((item) => item.productId === line.productId);
    if (existing) existing.quantity += Math.max(1, line.quantity);
    else cart.push({ productId: line.productId, quantity: Math.max(1, line.quantity), labourInLoan: true });
  }
  writeCart(cookies, cart);
  return redirect("/cart", 303);
};
