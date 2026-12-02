import { NextResponse } from "next/server";
import { generateTenantTemplateBuffer } from "@/services/bulkImportService";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const buffer = generateTenantTemplateBuffer();

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="smartpay_tenant_import_template.xlsx"',
      },
    });
  } catch (error: any) {
    console.error("[GET /api/tenants/template] Error:", error);
    return NextResponse.json(
      { error: "Failed to generate template", details: error.message },
      { status: 500 }
    );
  }
}
