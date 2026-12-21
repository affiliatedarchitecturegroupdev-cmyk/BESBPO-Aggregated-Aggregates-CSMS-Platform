import type { APIRoute } from "astro";
import { readCompare, writeCompare } from "../../../lib/compare.ts";
import { backTo, field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const productId = field(form, "productId", 80);
  writeCompare(
    cookies,
    readCompare(cookies).filter((id) => id !== productId),
  );
  return redirect(backTo(request, "/compare"), 303);
};
