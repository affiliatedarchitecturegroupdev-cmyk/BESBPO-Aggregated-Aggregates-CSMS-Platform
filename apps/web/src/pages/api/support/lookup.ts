import type { APIRoute } from "astro";
import { ApiError, api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const reference = field(form, "reference", 40).toUpperCase();
  const email = field(form, "email", 200);
  try {
    await api(`/v1/support/tickets/lookup`, { method: "POST", body: JSON.stringify({ reference, email }) });
    cookies.set("support_email", email, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 30,
      secure: import.meta.env.PROD,
    });
    return redirect(`/support/${encodeURIComponent(reference)}`, 303);
  } catch (error) {
    const code = error instanceof ApiError ? error.code : "offline";
    return redirect(`/support/${encodeURIComponent(reference)}?error=${encodeURIComponent(code)}`, 303);
  }
};
