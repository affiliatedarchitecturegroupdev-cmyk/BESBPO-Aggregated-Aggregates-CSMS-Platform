import type { APIRoute } from "astro";
import { baseUrl } from "../../lib/api.ts";
import { sessionToken } from "../../lib/session.ts";

export const GET: APIRoute = async ({ url, cookies }) => {
  const order = url.searchParams.get("order") ?? "";
  if (!/^[A-Za-z0-9-]{4,40}$/.test(order)) return new Response("order is required", { status: 400 });
  const token = sessionToken(cookies);
  if (!token) return new Response("staff session required", { status: 401 });
  const response = await fetch(`${baseUrl()}/v1/admin/orders/${encodeURIComponent(order)}/cash-invoice.pdf`, {
    headers: { authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (!response || !response.ok) return new Response("invoice not available", { status: response?.status ?? 502 });
  return new Response(response.body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": response.headers.get("content-disposition") ?? `attachment; filename="${order}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
};
