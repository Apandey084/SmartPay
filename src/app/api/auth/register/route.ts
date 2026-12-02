import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { hashPassword, signToken } from "@/lib/auth";
import { getOrCreateRoom } from "@/services/roomService";
import { handleApiError } from "@/lib/api-handler";

function generateOwnerCode(name: string): string {
  const clean = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
  const prefix = clean.padEnd(4, "X").slice(0, 4);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `SP-${prefix}-${random}`;
}

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters long"),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{10,15}$/, "Phone number must be 10 to 15 digits")
    .optional()
    .or(z.literal("")),
  role: z.enum(["OWNER", "TENANT"]).default("OWNER"),
  ownerCode: z.string().trim().optional(),
  roomNo: z.string().trim().optional(),
  proposedRentAmount: z.number().positive("Rent amount must be positive").optional(),
  proposedDueDay: z.number().int().min(1).max(28).optional(),
});

export async function POST(req: NextRequest) {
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
    const parsed = RegisterSchema.safeParse(body);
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

    const {
      name,
      email: normalizedEmail,
      password,
      phone,
      role,
      ownerCode,
      roomNo,
      proposedRentAmount,
      proposedDueDay,
    } = parsed.data;

    const cleanPhone = phone ? phone.replace(/\s+/g, "") : null;

    // Duplicate email / phone collision check
    const existingEmail = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingEmail) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please log in." },
        { status: 409 }
      );
    }

    if (cleanPhone) {
      const existingPhone = await prisma.user.findFirst({
        where: { phone: cleanPhone },
      });
      if (existingPhone) {
        return NextResponse.json(
          { error: "An account with this phone number already exists. Please log in." },
          { status: 409 }
        );
      }
    }

    let ownerUser = null;
    let finalOwnerCode: string | null = null;

    if (role === "TENANT") {
      if (!ownerCode) {
        return NextResponse.json(
          { error: "Owner Invite Code (ownerCode) is required for tenant self-signup" },
          { status: 400 }
        );
      }

      const formattedCode = ownerCode.toUpperCase();
      ownerUser = await prisma.user.findFirst({
        where: { ownerCode: formattedCode, role: "OWNER" },
      });

      if (!ownerUser) {
        return NextResponse.json(
          { error: `Invalid Owner Invite Code '${formattedCode}'. Please verify with your property owner.` },
          { status: 404 }
        );
      }
      finalOwnerCode = `SP-TNT-${Date.now().toString().slice(-4)}-${Math.floor(1000 + Math.random() * 9000)}`;
    } else {
      let unique = false;
      while (!unique) {
        finalOwnerCode = generateOwnerCode(name);
        const codeCollision = await prisma.user.findFirst({
          where: { ownerCode: finalOwnerCode },
        });
        if (!codeCollision) unique = true;
      }
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        phone: cleanPhone,
        passwordHash,
        role,
        ownerCode: finalOwnerCode,
        isActive: true,
      },
    });

    let tenantRecord = null;

    if (role === "TENANT" && ownerUser) {
      try {
        const existingTenant = await prisma.tenant.findFirst({
          where: {
            ownerId: ownerUser.id,
            email: normalizedEmail,
          },
        });

        if (existingTenant) {
          tenantRecord = await prisma.tenant.update({
            where: { id: existingTenant.id },
            data: {
              userId: user.id,
              onboardingStatus: "APPROVED",
              status: "ACTIVE",
              lifecycleStatus: "ACTIVE",
            },
          });
        } else {
          const roomNumber = (roomNo || "Room-101").trim();
          const room = await getOrCreateRoom(ownerUser.id, roomNumber, 2);

          tenantRecord = await prisma.tenant.create({
            data: {
              ownerId: ownerUser.id,
              userId: user.id,
              roomId: room.id,
              name,
              phone: cleanPhone || "9999999999",
              email: normalizedEmail,
              roomNo: roomNumber,
              rentAmount: proposedRentAmount || 10000,
              dueDateDay: proposedDueDay || 5,
              leaseStart: new Date(),
              status: "ACTIVE",
              onboardingStatus: "PENDING_APPROVAL",
              lifecycleStatus: "ACTIVE",
            },
          });
        }
      } catch (tenantErr) {
        // Atomic cleanup: prevent partial orphan user record
        await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
        throw tenantErr;
      }
    }

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    const redirectUrl = user.role === "OWNER" ? "/owner/dashboard" : "/tenant/dashboard";

    const response = NextResponse.json(
      {
        message: "User registered successfully",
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
          createdAt: user.createdAt,
        },
        tenant: tenantRecord,
      },
      { status: 201 }
    );

    response.cookies.set("smartpay_token", token, {
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });

    return response;
  } catch (error) {
    return handleApiError(error, "POST /api/auth/register");
  }
}
