import { type SessionClaims, signSession, verifySession } from "@csms/shared/auth";
import type { AstroCookies } from "astro";

export const SESSION_COOKIE = "csms_session";
export const sessionSecret = (): string => import.meta.env.SESSION_SECRET ?? "dev-only-change-me";
export const sessionToken = (cookies: AstroCookies): string | undefined => cookies.get(SESSION_COOKIE)?.value;

export async function readSession(cookies: AstroCookies): Promise<SessionClaims | null> {
  const token = sessionToken(cookies);
  if (!token) return null;
  const result = await verifySession(token, sessionSecret());
  return result.ok ? result.claims : null;
}

export async function writeSession(cookies: AstroCookies, claims: SessionClaims): Promise<void> {
  const token = await signSession(claims, sessionSecret(), 60 * 60 * 12);
  cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}
