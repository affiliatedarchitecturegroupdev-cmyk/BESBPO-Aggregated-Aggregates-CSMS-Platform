/**
 * HS256 session tokens. The storefront and console mint them; the API verifies them.
 * Supabase Auth replaces this issuer in production (decision D04); the claim shape stays.
 */
import { z } from "zod";
import { ROLES } from "./index.ts";

export const sessionClaimsSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(["customer", ...ROLES]),
  email: z.string().email().optional(),
  emailVerified: z.boolean().optional(),
  amr: z.array(z.enum(["pwd", "totp", "sso"])).optional(),
  name: z.string().optional(),
  iat: z.number().int().optional(),
  exp: z.number().int().optional(),
});
export type SessionClaims = z.infer<typeof sessionClaimsSchema>;
export type SessionRole = SessionClaims["role"];

const encoder = new TextEncoder();

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(claims: SessionClaims, secret: string, ttlSeconds = 60 * 60 * 24 * 7): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionClaims = { ...claims, iat: now, exp: now + ttlSeconds };
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const data = `${header}.${body}`;
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(data));
  return `${data}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export type SessionFailure = "malformed" | "bad_signature" | "expired" | "invalid_claims";

export async function verifySession(
  token: string,
  secret: string,
): Promise<{ ok: true; claims: SessionClaims } | { ok: false; reason: SessionFailure }> {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return { ok: false, reason: "malformed" };
  const [header, body, signature] = parts;
  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), base64UrlDecode(signature), encoder.encode(`${header}.${body}`));
  if (!valid) return { ok: false, reason: "bad_signature" };
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(base64UrlDecode(body)));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  const parsed = sessionClaimsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid_claims" };
  if (parsed.data.exp !== undefined && parsed.data.exp <= Math.floor(Date.now() / 1000)) return { ok: false, reason: "expired" };
  return { ok: true, claims: parsed.data };
}

const hex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Stable customer id for an email so signing in again keeps the same user row. */
export async function customerIdForEmail(email: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(email.trim().toLowerCase()));
  return `cust_${hex(new Uint8Array(digest)).slice(0, 24)}`;
}

export const bearerToken = (header: string | undefined | null): string | null => {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1] ?? null;
};
