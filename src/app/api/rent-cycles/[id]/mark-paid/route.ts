import { NextRequest } from "next/server";
import { POST as handleMarkPaidPost } from "@/app/api/invoices/[id]/mark-paid/route";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  return handleMarkPaidPost(req, context);
}
