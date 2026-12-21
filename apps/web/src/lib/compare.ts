import type { AstroCookies } from "astro";

export const COMPARE_COOKIE = "csms_compare";
export const COMPARE_LIMIT = 4;

export function readCompare(cookies: AstroCookies): string[] {
  const raw = cookies.get(COMPARE_COOKIE)?.value;
  if (!raw) return [];
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[a-z0-9_-]{1,80}$/i.test(id))
    .filter((id, index, all) => all.indexOf(id) === index)
    .slice(0, COMPARE_LIMIT);
}

export function writeCompare(cookies: AstroCookies, ids: string[]): void {
  cookies.set(COMPARE_COOKIE, ids.slice(0, COMPARE_LIMIT).join(","), {
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}
