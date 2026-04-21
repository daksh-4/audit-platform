import "server-only";
import { SignJWT, jwtVerify } from "jose";
import type { SessionPayload } from "./definitions";

const rawSecret = process.env.SESSION_SECRET;
if (!rawSecret || rawSecret.length < 32) {
  throw new Error(
    "SESSION_SECRET is missing or too short. Set it to a 32+ character hex string in .env. Generate with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
  );
}
const encodedKey = new TextEncoder().encode(rawSecret);

export const SESSION_COOKIE_NAME = "session";
export const SESSION_TTL_DAYS = 7;

export async function encryptSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ userId: payload.userId, email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_DAYS}d`)
    .sign(encodedKey);
}

export async function decryptSession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, encodedKey, { algorithms: ["HS256"] });
    if (typeof payload.userId !== "string" || typeof payload.email !== "string") return null;
    if (typeof payload.exp !== "number") return null;
    return {
      userId: payload.userId,
      email: payload.email,
      expiresAt: payload.exp * 1000,
    };
  } catch {
    return null;
  }
}
