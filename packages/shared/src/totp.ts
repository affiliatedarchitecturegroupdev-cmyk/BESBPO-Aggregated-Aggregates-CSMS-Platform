/** RFC 6238 TOTP over WebCrypto. Staff sessions must carry the `totp` authentication method. */
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(value: string): Uint8Array<ArrayBuffer> {
  const input = value.toUpperCase().replace(/[\s=]/g, "");
  let bits = 0;
  let buffer = 0;
  const out: number[] = [];
  for (const character of input) {
    const index = BASE32.indexOf(character);
    if (index < 0) throw new Error("invalid base32 secret");
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((buffer >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(new ArrayBuffer(out.length)).map((_, index) => out[index] ?? 0);
}

const counterBytes = (counter: number): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(new ArrayBuffer(8));
  const view = new DataView(bytes.buffer);
  view.setUint32(0, Math.floor(counter / 2 ** 32));
  view.setUint32(4, counter >>> 0);
  return bytes;
};

export async function totpCode(secret: string, atMs = Date.now(), period = 30, digits = 6): Promise<string> {
  const counter = Math.floor(atMs / 1000 / period);
  const key = await crypto.subtle.importKey("raw", base32Decode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, counterBytes(counter)));
  const offset = (signature[signature.length - 1] ?? 0) & 0x0f;
  const binary =
    (((signature[offset] ?? 0) & 0x7f) << 24) |
    ((signature[offset + 1] ?? 0) << 16) |
    ((signature[offset + 2] ?? 0) << 8) |
    (signature[offset + 3] ?? 0);
  return String(binary % 10 ** digits).padStart(digits, "0");
}

/** Accept the current step plus one step either side for clock drift. */
export async function verifyTotp(secret: string, code: string, atMs = Date.now(), window = 1): Promise<boolean> {
  const normalised = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(normalised)) return false;
  for (let step = -window; step <= window; step++) {
    if ((await totpCode(secret, atMs + step * 30_000)) === normalised) return true;
  }
  return false;
}
