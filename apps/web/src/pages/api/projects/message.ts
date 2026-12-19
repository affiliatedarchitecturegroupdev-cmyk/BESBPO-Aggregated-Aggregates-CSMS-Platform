import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";
import { sessionToken } from "../../../lib/session.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const token = sessionToken(cookies);
  if (!token) return redirect("/account?next=/services/project", 303);
  const form = await request.formData();
  const projectId = field(form, "projectId", 80);
  const body = field(form, "body", 500);
  if (!projectId || !body) return new Response("projectId and body are required", { status: 400 });
  await api(`/v1/projects/${encodeURIComponent(projectId)}/messages`, { method: "POST", token, body: JSON.stringify({ body }) }).catch(
    () => undefined,
  );
  return redirect(`/services/project?projectId=${encodeURIComponent(projectId)}`, 303);
};
