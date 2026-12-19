import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";
import { sessionToken } from "../../../lib/session.ts";
import { readWishlist, writeWishlist } from "../../../lib/wishlist.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const productId = field(form, "productId", 80);
  writeWishlist(
    cookies,
    readWishlist(cookies).filter((item) => item.productId !== productId),
  );
  const token = sessionToken(cookies);
  if (token) {
    await api(`/v1/wishlist/${encodeURIComponent(productId)}`, { method: "DELETE", token }).catch(() => undefined);
  }
  return redirect("/account/wishlist", 303);
};
