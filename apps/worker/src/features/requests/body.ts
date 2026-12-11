import type { RequestBody } from "@hookrelay/shared";

const BASE64_CHUNK_SIZE = 0x8000;

function toBase64(bytes: Uint8Array): string {
  let binary = "";

  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
    const chunk = bytes.subarray(offset, offset + BASE64_CHUNK_SIZE);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

/** Text is shown directly; anything that is not valid UTF-8 is returned as base64. */
export function encodeRequestBody(body: ArrayBuffer): RequestBody {
  const bytes = new Uint8Array(body);

  if (bytes.byteLength === 0) {
    return { encoding: "utf8", content: "", byteLength: 0 };
  }

  try {
    const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { encoding: "utf8", content, byteLength: bytes.byteLength };
  } catch {
    return { encoding: "base64", content: toBase64(bytes), byteLength: bytes.byteLength };
  }
}
