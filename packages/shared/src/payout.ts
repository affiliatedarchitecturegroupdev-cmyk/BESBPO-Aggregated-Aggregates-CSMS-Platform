/** Payout calendar and sealed bank details. Raw account numbers never sit in D1 in clear text. */
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const b64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromB64 = (value: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
};

const aesKey = async (secret: string): Promise<CryptoKey> => {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
};

export async function sealSecret(plain: string, secret: string): Promise<{ sealed: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), encoder.encode(plain));
  return { sealed: b64(new Uint8Array(ciphertext)), iv: b64(iv) };
}

export async function openSecret(sealed: string, iv: string, secret: string): Promise<string> {
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, await aesKey(secret), fromB64(sealed));
  return decoder.decode(plaintext);
}

/** South African fixed-date public holidays. Easter-based holidays are added by finance when the calendar is published. */
export const saPublicHolidays = (year: number): ReadonlySet<string> =>
  new Set([
    `${year}-01-01`,
    `${year}-03-21`,
    `${year}-04-27`,
    `${year}-05-01`,
    `${year}-06-16`,
    `${year}-08-09`,
    `${year}-09-24`,
    `${year}-12-16`,
    `${year}-12-25`,
    `${year}-12-26`,
  ]);

export function isWorkingDay(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00Z`);
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return false;
  return !saPublicHolidays(date.getUTCFullYear()).has(iso.slice(0, 10));
}

export function addWorkingDays(startIso: string, days: number): string {
  const date = new Date(`${startIso.slice(0, 10)}T00:00:00Z`);
  let remaining = days;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isWorkingDay(date.toISOString().slice(0, 10))) remaining--;
  }
  return date.toISOString().slice(0, 10);
}

/** Confirmed earnings are paid monthly, within 21 working days of month end. */
export const payoutDueDate = (periodEndIso: string): string => addWorkingDays(periodEndIso, 21);
