import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = "BAD_REQUEST") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Centralized error mapper for Next.js App Router API routes.
 * Converts Zod, Prisma/MongoDB, JWT, and unexpected errors into clean JSON responses.
 */
export function handleApiError(err: unknown, context = "API"): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const field = firstIssue?.path?.join(".") || "input";
    const message = firstIssue ? `${field}: ${firstIssue.message}` : "Validation failed";
    return NextResponse.json(
      { error: message, code: "VALIDATION_ERROR", details: err.flatten() },
      { status: 400 }
    );
  }

  const anyErr = err as any;
  const code = anyErr?.code;
  const name = anyErr?.name;
  const msg = String(anyErr?.message || "Internal server error");

  // JWT errors
  if (name === "TokenExpiredError" || name === "JsonWebTokenError") {
    return NextResponse.json(
      { error: "Session expired or invalid token. Please log in again.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  // Prisma / MongoDB duplicate key (P2002 / E11000)
  if (code === "P2002" || code === 11000 || msg.includes("E11000")) {
    return NextResponse.json(
      { error: "A record with this unique identifier already exists.", code: "DUPLICATE_RECORD" },
      { status: 409 }
    );
  }

  // Prisma / Mongoose invalid ObjectId / CastError (P2023)
  if (code === "P2023" || name === "CastError" || msg.includes("Malformed ObjectID")) {
    return NextResponse.json(
      { error: "Invalid identifier format.", code: "INVALID_ID" },
      { status: 400 }
    );
  }

  // Prisma record not found (P2025)
  if (code === "P2025") {
    return NextResponse.json(
      { error: "Requested record was not found.", code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  if (name === "ValidationError") {
    return NextResponse.json(
      { error: msg, code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }

  console.error(`[${context}] Unhandled error:`, err);
  return NextResponse.json(
    { error: "Internal server error", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}

/**
 * Higher-order wrapper for Next.js Route Handlers.
 */
export function withErrorHandler<T extends unknown[]>(
  handler: (req: NextRequest, ...args: T) => Promise<NextResponse>,
  context = "API"
) {
  return async (req: NextRequest, ...args: T): Promise<NextResponse> => {
    try {
      return await handler(req, ...args);
    } catch (err) {
      return handleApiError(err, context);
    }
  };
}
