import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";
import { sessionToken } from "../../../lib/session.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const token = sessionToken(cookies);
  if (!token) return redirect("/account?next=/services/maintenance", 303);
  const form = await request.formData();
  const planId = field(form, "planId", 80);
  const action = field(form, "action", 20);
  if (!planId || !action) return new Response("planId and action are required", { status: 400 });
  if (action === "subscribe") {
    await api(`/v1/maintenance-plans/${encodeURIComponent(planId)}/subscribe`, { method: "POST", token }).catch(() => undefined);
  } else {
    await api(`/v1/maintenance-plans/${encodeURIComponent(planId)}/status`, {
      method: "POST",
      token,
      body: JSON.stringify({ status: action }),
    }).catch(() => undefined);
  }
  return redirect("/services/maintenance", 303);
};
