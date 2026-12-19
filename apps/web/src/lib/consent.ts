export const CONSENT_COOKIE = "csms_consent";
export const CONSENT_VERSION = 1;

export interface Consent {
  analytics: boolean;
  marketing: boolean;
  version: number;
  at: string;
}

type CookieJar = { get(name: string): { value?: string } | undefined };

export function readConsent(cookies: CookieJar): Consent | null {
  const raw = cookies.get(CONSENT_COOKIE)?.value;
  if (!raw) return null;
  try {
    const value = JSON.parse(raw.includes("%") ? decodeURIComponent(raw) : raw) as Partial<Consent>;
    if (value.version !== CONSENT_VERSION) return null;
    return {
      analytics: value.analytics === true,
      marketing: value.marketing === true,
      version: CONSENT_VERSION,
      at: typeof value.at === "string" ? value.at : new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

export function consentCookieValue(consent: Omit<Consent, "version" | "at">): string {
  return JSON.stringify({ ...consent, version: CONSENT_VERSION, at: new Date().toISOString() } satisfies Consent);
}

export const safeNext = (value: FormDataEntryValue | null): string => {
  const next = String(value ?? "/");
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
};
