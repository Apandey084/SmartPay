import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { comparePassword, signToken } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rateLimit";
import { handleApiError } from "@/lib/api-handler";

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  expectedRole: z.enum(["OWNER", "TENANT"]).optional(),
});

export async function POST(req: NextRequest) {
  const rateLimit = checkRateLimit(req, { maxRequests: 60, windowMs: 60 * 1000, prefix: "auth_login" });
  if (!rateLimit.success) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait 1 minute." },
      { status: 429, headers: { "Retry-After": String(rateLimit.reset) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Bad Request: Empty or invalid JSON payload" },
      { status: 400 }
    );
  }

  try {
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue ? firstIssue.message : "Validation failed",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { email, password, expectedRole } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const isMatch = await comparePassword(password, user.passwordHash);
    if (!isMatch) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    if (user.isActive === false) {
      return NextResponse.json(
        { error: "Account has been offboarded by the property owner" },
        { status: 403 }
      );
    }

    if (expectedRole && user.role !== expectedRole) {
      if (user.role === "OWNER" && expectedRole === "TENANT") {
        return NextResponse.json(
          {
            error:
              "This account is registered as a Property Owner. Please switch to Owner Login or sign up with a Tenant email.",
          },
          { status: 403 }
        );
      }
      if (user.role === "TENANT" && expectedRole === "OWNER") {
        return NextResponse.json(
          {
            error:
              "This account is registered as a Tenant. Please switch to Tenant Login.",
          },
          { status: 403 }
        );
      }
      return NextResponse.json(
        { error: `Role mismatch: This account is registered as ${user.role}.` },
        { status: 403 }
      );
    }

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    const redirectUrl = user.role === "OWNER" ? "/owner/dashboard" : "/tenant/dashboard";

    const response = NextResponse.json({
      message: "Login successful",
      token,
      role: user.role,
      redirectUrl,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        ownerCode: user.ownerCode,
      },
    });

    response.cookies.set("smartpay_token", token, {
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });

    return response;
  } catch (error) {
    return handleApiError(error, "POST /api/auth/login");
  }
}
