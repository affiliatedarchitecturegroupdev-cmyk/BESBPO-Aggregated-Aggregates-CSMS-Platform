import type { APIRoute } from "astro";
import { api, describe } from "../../lib/api.ts";
import { field } from "../../lib/http.ts";
import { sessionToken } from "../../lib/session.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const key = field(form, "key", 60);
  const raw = field(form, "value", 200);
  let value: unknown = raw;
  try {
    value = JSON.parse(raw);
  } catch {
    value = raw;
  }
  try {
    await api("/v1/admin/settings", { method: "PUT", token: sessionToken(cookies), body: JSON.stringify({ key, value }) });
    return redirect("/settings?ok=1", 303);
  } catch (cause) {
    return redirect(`/settings?error=${encodeURIComponent(describe(cause))}`, 303);
  }
};
