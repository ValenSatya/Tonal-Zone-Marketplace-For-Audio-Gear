import crypto from "crypto";

const AUTH_SECRET =
  process.env.AUTH_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  "tonalzone-secure-auth-secret-audiophile-iem-marketplace-2025";

/**
 * Hashes a password using PBKDF2 with salt.
 * Output format: pbkdf2:<salt>:<iterations>:<hexHash>
 */
export function hashPassword(password: string): string {
  const cleanPassword = (password || "").trim();
  const salt = crypto.randomBytes(16).toString("hex");
  const iterations = 10000;
  const hash = crypto.pbkdf2Sync(cleanPassword, salt, iterations, 32, "sha256").toString("hex");
  return `pbkdf2:${salt}:${iterations}:${hash}`;
}

/**
 * Verifies a plain password against a stored PBKDF2 or legacy SHA-256 hash.
 */
export function verifyPassword(password: string, storedHash?: string | null): boolean {
  if (!storedHash || !password) return false;
  const cleanPassword = password.trim();

  if (storedHash.startsWith("pbkdf2:")) {
    const parts = storedHash.split(":");
    if (parts.length === 4) {
      const [, salt, iterationsStr, originalHash] = parts;
      const iterations = parseInt(iterationsStr, 10) || 10000;
      const hash = crypto.pbkdf2Sync(cleanPassword, salt, iterations, 32, "sha256").toString("hex");
      try {
        return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(originalHash, "hex"));
      } catch {
        return false;
      }
    }
  }

  if (storedHash.length === 64 && /^[0-9a-f]+$/i.test(storedHash)) {
    const sha = crypto.createHash("sha256").update(cleanPassword).digest("hex");
    try {
      return crypto.timingSafeEqual(Buffer.from(sha), Buffer.from(storedHash));
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Signs a session payload with HMAC-SHA256.
 * Result format: <base64urlPayload>.<signature>
 */
export function signSession(payload: unknown): string {
  const jsonStr = JSON.stringify(payload);
  const base64Data = Buffer.from(jsonStr).toString("base64url");
  const signature = crypto.createHmac("sha256", AUTH_SECRET).update(base64Data).digest("hex");
  return `${base64Data}.${signature}`;
}

/**
 * Strictly verifies and decodes an HMAC-SHA256 signed session cookie.
 */
export function verifySession<T = unknown>(token?: string | null): T | null {
  if (!token) return null;
  try {
    const decodedToken = decodeURIComponent(token).trim();
    const lastDotIndex = decodedToken.lastIndexOf(".");
    if (lastDotIndex <= 0) return null;

    const base64Data = decodedToken.slice(0, lastDotIndex);
    const signature = decodedToken.slice(lastDotIndex + 1);
    if (signature.length !== 64 || !/^[0-9a-fA-F]+$/.test(signature)) return null;

    const expectedSignature = crypto.createHmac("sha256", AUTH_SECRET).update(base64Data).digest("hex");
    const sigBuf = Buffer.from(signature, "hex");
    const expBuf = Buffer.from(expectedSignature, "hex");

    if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
      const jsonStr = Buffer.from(base64Data, "base64url").toString("utf-8");
      return JSON.parse(jsonStr) as T;
    }
  } catch (err) {
    console.error("[Auth Security] Failed to verify session:", err);
  }
  return null;
}
