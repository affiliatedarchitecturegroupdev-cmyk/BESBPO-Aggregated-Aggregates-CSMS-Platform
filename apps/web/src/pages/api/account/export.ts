import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { sessionToken } from "../../../lib/session.ts";

export const GET: APIRoute = async ({ cookies }) => {
  const token = sessionToken(cookies);
  if (!token) return new Response("Sign in to export your data.", { status: 401 });
  try {
    const data = await api<{ reference: string }>("/v1/account/export", { token }, 8000);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${data.reference.toLowerCase()}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    return new Response("The export could not be created. Try again.", { status: 502 });
  }
};
