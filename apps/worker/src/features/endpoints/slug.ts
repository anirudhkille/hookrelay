import { ENDPOINT_SLUG_LENGTH } from "@hookrelay/shared";

// Base32 without 0 or 1, so slugs are easy to read and type.
const SLUG_ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

/** Generates a URL-safe, case-insensitive endpoint slug. */
export function generateSlug(length = ENDPOINT_SLUG_LENGTH): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);

  let slug = "";
  for (const byte of bytes) {
    slug += SLUG_ALPHABET.charAt(byte % SLUG_ALPHABET.length);
  }

  return slug;
}
