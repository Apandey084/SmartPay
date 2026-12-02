import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";

const JWT_SECRET = process.env.JWT_SECRET || "smartpay_fallback_secret_key_2026";
const TOKEN_EXPIRY = "7d";

export interface JWTPayload {
  userId: string;
  id?: string;
  email: string;
  role: "OWNER" | "TENANT";
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(payload: JWTPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
}

export function verifyToken(token: string): JWTPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    if (decoded && decoded.userId && !decoded.id) {
      decoded.id = decoded.userId;
    }
    return decoded as JWTPayload;
  } catch (err) {
    return null;
  }
}

/**
 * Extracts and verifies JWT from:
 * 1. Authorization: Bearer <token> header (case-insensitive)
 * 2. HTTP Cookies: smartpay_token, token, auth_token
 */
export function getAuthenticatedUser(req: NextRequest): JWTPayload | null {
  let token: string | null = null;

  // 1. Authorization: Bearer <token>
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    token = authHeader.substring(7).trim();
  }

  // 2. HTTP cookie fallback
  if (!token) {
    token =
      req.cookies.get("smartpay_token")?.value ||
      req.cookies.get("token")?.value ||
      req.cookies.get("auth_token")?.value ||
      null;
  }

  // 3. Optional query parameter fallback (e.g. downloads)
  if (!token) {
    token = req.nextUrl.searchParams.get("token");
  }

  if (!token) {
    return null;
  }

  return verifyToken(token);
}

export const getAuthUser = getAuthenticatedUser;
