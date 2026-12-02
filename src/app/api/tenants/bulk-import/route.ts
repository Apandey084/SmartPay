import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { processBulkTenantImport } from "@/services/bulkImportService";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser || authUser.role !== "OWNER") {
      return NextResponse.json(
        { error: "Unauthorized: Owner authentication required" },
        { status: 401 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    let buffer: Buffer;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return NextResponse.json({ error: "Missing file in form data" }, { status: 400 });
      }
      const arrayBuffer = await file.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
    } else if (contentType.includes("application/json")) {
      const body = await req.json().catch(() => null);
      if (!body) {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
      }
      if (body.base64) {
        buffer = Buffer.from(body.base64, "base64");
      } else if (Array.isArray(body.rows)) {
        // Direct rows passed - convert to xlsx buffer
        const XLSX = await import("xlsx");
        const ws = XLSX.utils.json_to_sheet(body.rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Import");
        buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
      } else {
        return NextResponse.json({ error: "Expected 'file' in multipart, 'base64', or 'rows' array in JSON" }, { status: 400 });
      }
    } else {
      // Raw octet-stream
      const arrayBuffer = await req.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
    }

    if (!buffer || buffer.length === 0) {
      return NextResponse.json({ error: "File buffer is empty" }, { status: 400 });
    }

    const result = await processBulkTenantImport(authUser.userId, buffer);
    return NextResponse.json(result, { status: 200 });
  } catch (error: any) {
    console.error("[POST /api/tenants/bulk-import] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to process bulk import" },
      { status: 500 }
    );
  }
}
