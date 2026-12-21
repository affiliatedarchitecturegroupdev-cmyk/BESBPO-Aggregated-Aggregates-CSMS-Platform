import type { APIRoute } from "astro";
import { api } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ url, redirect }) => {
  const token = url.searchParams.get("token") ?? "";
  if (token) {
    await api("/v1/cart/reminders/unsubscribe", { method: "POST", body: JSON.stringify({ token }) }).catch(() => undefined);
  }
  return redirect("/cart?reminder=unsubscribed", 303);
};
