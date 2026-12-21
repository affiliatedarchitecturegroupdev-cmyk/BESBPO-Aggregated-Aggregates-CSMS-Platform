import type { APIRoute } from "astro";
import { api } from "../../lib/api.ts";
import { field } from "../../lib/http.ts";
import { sessionToken } from "../../lib/session.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const token = sessionToken(cookies);
  const form = await request.formData();
  const productId = field(form, "productId", 80);
  if (!token) return redirect(`/account?error=signin&next=${encodeURIComponent(`/?p=${productId}#specs`)}`);
  if (!productId) return redirect("/");
  const targetRand = Number(field(form, "targetPrice", 20));
  const targetPriceCents = Number.isFinite(targetRand) && targetRand > 0 ? Math.round(targetRand * 100) : undefined;
  try {
    await api("/v1/price-alerts", {
      method: "POST",
      token,
      body: JSON.stringify({ productId, ...(targetPriceCents === undefined ? {} : { targetPriceCents }) }),
    });
    return redirect(`/?p=${encodeURIComponent(productId)}&alert=created#specs`);
  } catch {
    return redirect(`/?p=${encodeURIComponent(productId)}&alert=error#specs`);
  }
};
