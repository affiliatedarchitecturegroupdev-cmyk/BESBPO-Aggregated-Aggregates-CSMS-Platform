import type { APIRoute } from "astro";
import { COMPARE_LIMIT, readCompare, writeCompare } from "../../../lib/compare.ts";
import { backTo, field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const productId = field(form, "productId", 80);
  if (!productId) return new Response("productId is required", { status: 400 });
  const ids = readCompare(cookies);
  if (!ids.includes(productId)) ids.push(productId);
  writeCompare(cookies, ids.slice(-COMPARE_LIMIT));
  return redirect(backTo(request, "/compare"), 303);
};
