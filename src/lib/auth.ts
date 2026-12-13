import crypto from "crypto";
import bcrypt from "bcryptjs";
import { MainUserRow } from "@/db/schema";

const JWT_SECRET =
  process.env.JWT_SECRET || "markwise-main-system-super-secret-jwt-key-2025";

export const AUTH_COOKIE_NAME = "markwise_main_token";

export interface PublicMainUser {
  id: string;
  email: string;
  full_name: string;
  auth_provider: string;
  avatar_url: string | null;
  plan: string;
  credits: number;
  created_at: Date;
}

export function sanitizeUser(user: MainUserRow): PublicMainUser {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    auth_provider: user.auth_provider,
    avatar_url: user.avatar_url ?? null,
    plan: user.plan,
    credits: user.credits ?? 5,
    created_at: user.created_at,
  };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf-8");
}

export function signAuthToken(userId: string, email: string): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: userId,
      email,
      iat: now,
      exp: now + 60 * 60 * 24 * 7, // 7 days
    })
  );
  const signature = base64UrlEncode(
    crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${signature}`;
}

export function verifyAuthToken(token: string): { sub: string; email: string } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${payload}`).digest()
    );
    if (signature.length !== expectedSig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(payload));
    if (!decoded?.sub || !decoded?.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { sub: String(decoded.sub), email: String(decoded.email || "") };
  } catch {
    return null;
  }
}
