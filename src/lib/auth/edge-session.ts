const AUTH_SECRET =
  process.env.AUTH_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  "tonalzone-secure-auth-secret-audiophile-iem-marketplace-2025";

/**
 * Edge-runtime compatible HMAC-SHA256 verification for Next.js middleware.
 * Uses only Web Crypto API so Edge Middleware bundles zero Node built-ins.
 */
export async function verifySessionEdge<T = unknown>(token?: string | null): Promise<T | null> {
  if (!token) return null;
  try {
    const decodedToken = decodeURIComponent(token).trim();
    const lastDotIndex = decodedToken.lastIndexOf(".");
    if (lastDotIndex <= 0) return null;

    const base64Data = decodedToken.slice(0, lastDotIndex);
    const signatureHex = decodedToken.slice(lastDotIndex + 1).toLowerCase();
    if (signatureHex.length !== 64 || !/^[0-9a-f]+$/.test(signatureHex)) return null;

    const enc = new TextEncoder();
    const key = await globalThis.crypto.subtle.importKey(
      "raw",
      enc.encode(AUTH_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBytes = await globalThis.crypto.subtle.sign("HMAC", key, enc.encode(base64Data));
    const expectedHex = Array.from(new Uint8Array(sigBytes))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    if (expectedHex !== signatureHex) return null;

    const b64 = base64Data.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const jsonBytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    const jsonStr = new TextDecoder().decode(jsonBytes);
    return JSON.parse(jsonStr) as T;
  } catch {
    return null;
  }
}
