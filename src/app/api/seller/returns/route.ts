import { NextResponse } from "next/server";
import { returnRepo } from "@/lib/supabase-db";
import { requireSellerStore } from "@/lib/auth/guard";

export async function GET(request: Request) {
  const sellerAuth = await requireSellerStore(request);
  if (sellerAuth.error) return sellerAuth.error;
  const { store } = sellerAuth;

  try {
    const returns = await returnRepo.findByStoreId(store.id);
    return NextResponse.json({
      success: true,
      storeId: store.id,
      storeName: store.storeName,
      returns,
    });
  } catch (error: any) {
    console.error("Error fetching seller returns:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil daftar retur toko." },
      { status: 500 }
    );
  }
}
