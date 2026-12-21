import type { APIRoute } from "astro";
import { writeCompare } from "../../../lib/compare.ts";
import { backTo } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  writeCompare(cookies, []);
  return redirect(backTo(request, "/compare"), 303);
};
