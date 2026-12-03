import { NextResponse } from "next/server";
import { requireOrderAccess } from "@/lib/auth/guard";
import { getMidtransTransactionStatus } from "@/lib/escrow";
import { orderRepo } from "@/lib/supabase-db";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const orderId = String(body.orderId || "").trim();

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: "Order ID wajib disertakan." },
        { status: 400 }
      );
    }

    const access = await requireOrderAccess(orderId, "buyer");
    if (access.error) return access.error;

    const order = access.order;
    const midtransOrderId = order.parentOrderId || order.id;

    // Idempotent shortcut if order is already paid or holding escrow
    if (
      order.paymentStatus === "PAID" ||
      ["HELD_IN_ESCROW", "IN_TRANSIT", "DELIVERED", "FUNDS_RELEASED_TO_SELLER"].includes(order.escrowStatus)
    ) {
      return NextResponse.json({
        success: true,
        verified: true,
        status: "settlement",
        order,
      });
    }

    // Demo fallback mode ONLY when Midtrans Snap issued a local snap-demo-* token
    if (order.midtransSnapToken?.startsWith("snap-demo-")) {
      if (body.confirmDemo === true) {
        const updated = await orderRepo.markAsPaid(midtransOrderId);
        return NextResponse.json({
          success: true,
          verified: true,
          status: "settlement",
          isDemoFallback: true,
          order: updated || order,
        });
      }
      return NextResponse.json({
        success: true,
        verified: false,
        status: "pending",
        isDemoFallback: true,
        order,
      });
    }

    // Verify directly against Midtrans Core API v2
    const statusRes = await getMidtransTransactionStatus(midtransOrderId);
    if (!statusRes.success) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: statusRes.error || "Gagal memverifikasi status pembayaran dengan Midtrans.",
        },
        { status: 502 }
      );
    }

    const txStatus = (statusRes.transactionStatus || "pending").toLowerCase();
    const isSettled =
      txStatus === "settlement" ||
      (txStatus === "capture" && (!statusRes.fraudStatus || statusRes.fraudStatus.toLowerCase() === "accept"));

    if (isSettled) {
      const updated = await orderRepo.markAsPaid(midtransOrderId);
      return NextResponse.json({
        success: true,
        verified: true,
        status: txStatus,
        paymentType: statusRes.paymentType,
        grossAmount: statusRes.grossAmount,
        order: updated || order,
      });
    }

    if (txStatus === "expire" || txStatus === "cancel" || txStatus === "deny") {
      if (order.escrowStatus === "PAYMENT_PENDING") {
        await orderRepo.cancelOrder(midtransOrderId, `Pembayaran Midtrans berstatus ${txStatus}`, "BUYER");
      }
      const refreshed = (await orderRepo.findById(midtransOrderId)) || order;
      return NextResponse.json({
        success: true,
        verified: false,
        status: txStatus,
        order: refreshed,
      });
    }

    return NextResponse.json({
      success: true,
      verified: false,
      status: txStatus,
      order,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to verify Midtrans payment";
    console.error("[Verify Payment API Error]:", error);
    return NextResponse.json(
      { success: false, verified: false, error: errorMsg },
      { status: 500 }
    );
  }
}
