import { NextResponse } from "next/server";
import { requireOrderAccess } from "@/lib/auth/guard";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await requireOrderAccess(id, "either");
    if (access.error) return access.error;

    return NextResponse.json({
      success: true,
      order: access.order,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to fetch order details";
    console.error("[Orders API] Error fetching order:", error);
    return NextResponse.json(
      { success: false, error: errorMsg },
      { status: 500 }
    );
  }
}
