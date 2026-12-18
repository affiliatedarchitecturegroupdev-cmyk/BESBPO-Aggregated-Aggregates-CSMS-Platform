import type { APIRoute } from "astro";
import { CART_COOKIE } from "../../../lib/cart.ts";

export const POST: APIRoute = async ({ cookies, redirect }) => {
  cookies.delete(CART_COOKIE, { path: "/" });
  return redirect("/cart", 303);
};
