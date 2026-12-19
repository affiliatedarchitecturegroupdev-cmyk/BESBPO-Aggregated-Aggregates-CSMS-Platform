import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";
import { sessionToken } from "../../../lib/session.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const token = sessionToken(cookies);
  if (!token) return redirect("/account?next=/services/small-works", 303);
  const form = await request.formData();
  const jobId = field(form, "jobId", 80);
  const bidId = field(form, "bidId", 80);
  if (!jobId || !bidId) return new Response("jobId and bidId are required", { status: 400 });
  await api(`/v1/works/${encodeURIComponent(jobId)}/award`, { method: "POST", token, body: JSON.stringify({ bidId }) }).catch(
    () => undefined,
  );
  return redirect("/services/small-works", 303);
};
