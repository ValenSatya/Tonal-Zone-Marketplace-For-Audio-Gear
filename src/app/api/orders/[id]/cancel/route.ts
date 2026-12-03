import { NextResponse } from "next/server";
import { orderRepo } from "@/lib/supabase-db";
import { requireOrderAccess } from "@/lib/auth/guard";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await requireOrderAccess(id, "either");
    if (access.error) return access.error;

    const body = await request.json().catch(() => ({}));
    const reason = body.reason?.trim() || "Dibatalkan oleh pembeli";
    const isSellerActor =
      Boolean(access.user.storeId) &&
      access.order.storeId === access.user.storeId &&
      access.order.buyerEmail?.toLowerCase() !== access.user.email.toLowerCase();
    const cancelledBy = (
      access.user.role === "ADMIN"
        ? body.cancelledBy === "SELLER"
          ? "SELLER"
          : "BUYER"
        : isSellerActor
        ? "SELLER"
        : "BUYER"
    ) as "BUYER" | "SELLER";

    const result = await orderRepo.cancelOrder(id, reason, cancelledBy);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Gagal membatalkan pesanan." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Pesanan #${id} berhasil dibatalkan. Dana escrow dikembalikan 100%.`,
      order: result.order,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Terjadi kesalahan server.";
    console.error("[Cancel Order API Error]:", error);
    return NextResponse.json(
      { success: false, error: errorMsg },
      { status: 500 }
    );
  }
}
