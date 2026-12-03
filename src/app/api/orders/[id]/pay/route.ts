import { NextResponse } from "next/server";
import { orderRepo } from "@/lib/supabase-db";
import { requireOrderAccess } from "@/lib/auth/guard";
import { getMidtransTransactionStatus } from "@/lib/escrow";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await requireOrderAccess(id, "buyer");
    if (access.error) return access.error;

    const body = await request.json().catch(() => ({}));
    const midtransOrderId = access.order.parentOrderId || access.order.id;
    const isDemoOrder = Boolean(access.order.midtransSnapToken?.startsWith("snap-demo-"));

    if (access.user.role !== "ADMIN" && !isDemoOrder) {
      const statusRes = await getMidtransTransactionStatus(midtransOrderId);
      const txStatus = (statusRes.transactionStatus || "").toLowerCase();
      const isSettled =
        statusRes.success &&
        (txStatus === "settlement" ||
          (txStatus === "capture" && (!statusRes.fraudStatus || statusRes.fraudStatus.toLowerCase() === "accept")));

      if (!isSettled && access.order.paymentStatus !== "PAID") {
        return NextResponse.json(
          {
            success: false,
            error: "Pembayaran belum terverifikasi di Midtrans. Selesaikan pembayaran pada popup Midtrans Snap atau cek status di halaman pembayaran.",
            midtransStatus: txStatus || "pending",
          },
          { status: 402 }
        );
      }
    }

    const updated = await orderRepo.markAsPaid(id);

    if (!updated) {
      return NextResponse.json(
        { success: false, error: `Order #${id} could not be updated.` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Payment successful. Funds for order #${id} are securely held in TonalZone Escrow.`,
      order: updated,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to process order payment";
    console.error("[Orders API] Error processing payment:", error);
    return NextResponse.json(
      { success: false, error: errorMsg },
      { status: 500 }
    );
  }
}
