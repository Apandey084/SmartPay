import { NextRequest } from "next/server";
import { GET as handleReceiptGet } from "@/app/api/invoices/[id]/receipt/route";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: { id: string } }
) {
  return handleReceiptGet(req, context);
}
