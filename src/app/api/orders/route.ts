import { NextResponse } from "next/server";
import { orderRepo } from "@/lib/supabase-db";
import { requireAuth } from "@/lib/auth/guard";

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get("email")?.trim().toLowerCase();
    const storeId = searchParams.get("storeId")?.trim();

    let orders;
    if (auth.user.role === "ADMIN") {
      if (storeId) {
        orders = await orderRepo.findByStoreId(storeId);
      } else if (email) {
        orders = await orderRepo.findByBuyerEmail(email);
      } else {
        orders = await orderRepo.getAll();
      }
    } else if (storeId) {
      if (auth.user.storeId !== storeId) {
        return NextResponse.json(
          { success: false, error: "Akses ditolak. Anda tidak memiliki izin melihat pesanan toko ini." },
          { status: 403 }
        );
      }
      orders = await orderRepo.findByStoreId(storeId);
    } else {
      if (email && email !== auth.user.email.toLowerCase()) {
        return NextResponse.json(
          { success: false, error: "Akses ditolak. Anda hanya dapat melihat pesanan akun Anda sendiri." },
          { status: 403 }
        );
      }
      orders = await orderRepo.findByBuyerEmail(auth.user.email);
    }

    return NextResponse.json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to fetch orders";
    console.error("[Orders API] Error fetching orders:", error);
    return NextResponse.json(
      { success: false, error: errorMsg },
      { status: 500 }
    );
  }
}
