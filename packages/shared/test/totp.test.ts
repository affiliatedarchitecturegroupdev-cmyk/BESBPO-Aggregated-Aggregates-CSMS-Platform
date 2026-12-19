import assert from "node:assert/strict";
import { test } from "node:test";
import { base32Decode, totpCode, verifyTotp } from "../src/totp.ts";

const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("TOTP matches the RFC 6238 SHA-1 vectors", async () => {
  const vectors: [number, string][] = [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ];
  for (const [seconds, expected] of vectors) {
    assert.equal(await totpCode(RFC_SECRET, seconds * 1000, 30, 8), expected);
  }
});

test("TOTP verification accepts one step of drift and rejects a wrong code", async () => {
  const at = 1_700_000_000_000;
  const code = await totpCode(RFC_SECRET, at);
  assert.equal(await verifyTotp(RFC_SECRET, code, at), true);
  assert.equal(await verifyTotp(RFC_SECRET, code, at + 30_000), true);
  assert.equal(await verifyTotp(RFC_SECRET, "000000", at), false);
  assert.equal(await verifyTotp(RFC_SECRET, "12345", at), false);
});

test("base32 decoding ignores spaces and padding", () => {
  assert.deepEqual(base32Decode("JBSW Y3DP EHPK 3PXP"), base32Decode("JBSWY3DPEHPK3PXP===="));
});
