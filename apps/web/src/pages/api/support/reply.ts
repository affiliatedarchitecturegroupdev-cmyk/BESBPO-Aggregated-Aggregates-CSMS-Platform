import type { APIRoute } from "astro";
import { ApiError, api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const reference = field(form, "reference", 40).toUpperCase();
  const email = cookies.get("support_email")?.value ?? "";
  const body = field(form, "body", 4000);
  try {
    await api(`/v1/support/tickets/${encodeURIComponent(reference)}/reply`, {
      method: "POST",
      body: JSON.stringify({ reference, email, body }),
    });
    return redirect(`/support/${encodeURIComponent(reference)}?replied=1`, 303);
  } catch (error) {
    const code = error instanceof ApiError ? error.code : "offline";
    return redirect(`/support/${encodeURIComponent(reference)}?error=${encodeURIComponent(code)}`, 303);
  }
};
