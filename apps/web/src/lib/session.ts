import { customerIdForEmail, type SessionClaims, signSession, verifySession } from "@csms/shared/auth";
import type { AstroCookies } from "astro";
import { api } from "./api.ts";

export const SESSION_COOKIE = "csms_session";
export const SESSION_ID_COOKIE = "csms_sid";

/** Dev fallback only. Production sets SESSION_SECRET in Cloudflare secrets. */
export const sessionSecret = (): string => import.meta.env.SESSION_SECRET ?? "dev-only-change-me";

export const sessionToken = (cookies: AstroCookies): string | undefined => cookies.get(SESSION_COOKIE)?.value;

export async function readSession(cookies: AstroCookies): Promise<SessionClaims | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const result = await verifySession(token, sessionSecret());
  return result.ok ? result.claims : null;
}

export async function writeSession(cookies: AstroCookies, claims: SessionClaims): Promise<void> {
  const token = await signSession(claims, sessionSecret(), 60 * 60 * 24 * 30);
  cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function clearSession(cookies: AstroCookies): void {
  cookies.delete(SESSION_COOKIE, { path: "/" });
}

/** Sign in with only an email. The stable id keeps the same user row on every sign-in. */
export async function ensureCustomer(cookies: AstroCookies, email: string, name?: string): Promise<SessionClaims> {
  const existing = await readSession(cookies);
  const normalised = email.trim().toLowerCase();
  const sameEmail = existing?.role === "customer" && existing.email?.toLowerCase() === normalised;
  const claims: SessionClaims = {
    sub: await customerIdForEmail(normalised),
    role: "customer",
    email: normalised,
    emailVerified: sameEmail ? (existing.emailVerified ?? false) : false,
    ...(name ? { name } : existing?.name ? { name: existing.name } : {}),
  };
  await writeSession(cookies, claims);
  try {
    const token = cookies.get(SESSION_COOKIE)?.value;
    const started = await api<{ id: string }>("/v1/account/sessions", {
      method: "POST",
      token,
      body: JSON.stringify({ method: "email" }),
    });
    cookies.set(SESSION_ID_COOKIE, started.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: import.meta.env.PROD,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  } catch {
    // Session history is a convenience; sign-in still succeeds when the API is offline.
  }
  return claims;
}
