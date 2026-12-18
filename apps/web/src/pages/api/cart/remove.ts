import type { APIRoute } from "astro";
import { readCart, writeCart } from "../../../lib/cart.ts";
import { backTo, field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const productId = field(form, "productId", 80);
  writeCart(
    cookies,
    readCart(cookies).filter((line) => line.productId !== productId),
  );
  return redirect(backTo(request, "/cart"), 303);
};
