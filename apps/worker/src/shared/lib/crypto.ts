const encoder = new TextEncoder();

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

function toHex(signature: ArrayBuffer): string {
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** Keyed hash used to store session tokens without keeping the raw token. */
export async function hmacSha256Hex(secret: string, value: string): Promise<string> {
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));

  return toHex(signature);
}

/** HMAC over raw request bytes for signed webhook deliveries. */
export async function hmacSha256HexBytes(secret: string, value: ArrayBuffer): Promise<string> {
  const key = await importHmacKey(secret);
  // Re-wrap the bytes so values crossing an isolate boundary are valid BufferSources.
  const signature = await crypto.subtle.sign("HMAC", key, new Uint8Array(value));

  return toHex(signature);
}

/** A URL-safe random token with 256 bits of entropy by default. */
export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);

  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Compares two strings without an early exit on the first difference. */
export function timingSafeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }

  return difference === 0;
}
