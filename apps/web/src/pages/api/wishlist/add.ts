import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";
import { sessionToken } from "../../../lib/session.ts";
import { addToWishlist } from "../../../lib/wishlist.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const productId = field(form, "productId", 80);
  if (!productId) return new Response("productId is required", { status: 400 });
  const quantity = Math.min(Math.max(Number(form.get("quantity") ?? 1) || 1, 1), 10_000);
  addToWishlist(cookies, productId, quantity);
  const token = sessionToken(cookies);
  if (token) {
    await api("/v1/wishlist", { method: "POST", token, body: JSON.stringify({ productId, quantity }) }).catch(() => undefined);
  }
  return redirect("/account/wishlist", 303);
};
