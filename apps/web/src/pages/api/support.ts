import type { APIRoute } from "astro";
import { ApiError, api } from "../../lib/api.ts";
import { field } from "../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const payload = {
    fullName: field(form, "fullName", 120),
    email: field(form, "email", 200),
    subject: field(form, "subject", 160),
    message: field(form, "message", 4000),
    category: field(form, "category", 40) || "other",
    orderReference: field(form, "orderReference", 80) || null,
    complaint: form.get("complaint") === "1",
  };
  try {
    const created = await api<{ reference: string }>("/v1/support/tickets", { method: "POST", body: JSON.stringify(payload) }, 6000);
    cookies.set("support_email", payload.email, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 30,
      secure: import.meta.env.PROD,
    });
    return redirect(`/support/${encodeURIComponent(created.reference)}?created=1`, 303);
  } catch (error) {
    const code = error instanceof ApiError ? error.code : "offline";
    return redirect(`/support/new?error=${encodeURIComponent(code)}`, 303);
  }
};
