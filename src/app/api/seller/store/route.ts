import { NextResponse } from "next/server";
import { storeRepo } from "@/lib/supabase-db";
import { requireSellerStore } from "@/lib/auth/guard";

/**
 * GET /api/seller/store
 * Fetch profile for the current seller's store.
 */
export async function GET(request: Request) {
  const sellerAuth = await requireSellerStore(request);
  if (sellerAuth.error) return sellerAuth.error;
  const { store } = sellerAuth;

  try {

    const isOfficialBrand = store.storeType === "OFFICIAL_BRAND";

    return NextResponse.json({
      success: true,
      store: {
        id: store.id,
        userId: store.userId,
        storeName: store.storeName,
        description: store.description,
        status: store.status,
        address: store.address || "Jakarta",
        bankName: store.bankName || "BCA",
        bankAccount: store.bankAccount || "",
        logo: store.logo || store.avatarUrl || null,
        banner: store.banner || store.bannerUrl || null,
        avatarUrl: store.avatarUrl || store.logo || null,
        bannerUrl: store.bannerUrl || store.banner || null,
        createdAt: store.createdAt,
        storeType: store.storeType || "RETAIL_MERCHANT",
        brandName: store.brandName || null,
        isOfficialBrand,
        // Brand-specific acoustic profile & reseller assets
        ...(isOfficialBrand
          ? {
              brandAcousticPhilosophy:
                "Moondrop Acoustic Laboratory adheres to scientific electroacoustic design based on the VDSF (Virtual Diffuse Sound Field) Target Curve, combining high-resolution beryllium and planar driver topologies with reference tonal accuracy.",
              tuningTargetCurve: "Moondrop VDSF Target 2024 / Harman Neutral IE",
              squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/",
              authorizedResellers: [
                { name: "Bass Audio Official Store", city: "Jakarta Pusat", verified: true },
                { name: "Kuping Sensi", city: "Bandung", verified: true },
                { name: "Inti Pratama Audio", city: "Surabaya", verified: true },
              ],
            }
          : {}),
      },
    });
  } catch (error: any) {
    console.error("[API /api/seller/store GET] Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to retrieve store profile" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/seller/store
 * Update store profile & settings.
 */
export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const {
      storeId: explicitStoreId,
      email: explicitEmail,
      storeName,
      description,
      address,
      bankName,
      bankAccount,
      nik,
      ktpUrl,
      logo,
      banner,
      avatarUrl,
      bannerUrl,
      storeAvatar,
      storeBanner,
    } = body;

    const sellerAuth = await requireSellerStore(request, {
      storeId: explicitStoreId,
      email: explicitEmail,
    });
    if (sellerAuth.error) return sellerAuth.error;
    const targetStore = sellerAuth.store;

    const finalLogo = logo !== undefined ? logo : (avatarUrl !== undefined ? avatarUrl : storeAvatar);
    const finalBanner = banner !== undefined ? banner : (bannerUrl !== undefined ? bannerUrl : storeBanner);

    const updates: any = {};
    if (storeName) updates.storeName = storeName.trim();
    if (description !== undefined) updates.description = description;
    if (address !== undefined) updates.address = address;
    if (bankName !== undefined) updates.bankName = bankName;
    if (bankAccount !== undefined) updates.bankAccount = bankAccount;
    if (nik !== undefined) updates.nik = nik;
    if (ktpUrl !== undefined) updates.ktpUrl = ktpUrl;
    if (finalLogo !== undefined) {
      updates.logo = finalLogo;
      updates.avatarUrl = finalLogo;
    }
    if (finalBanner !== undefined) {
      updates.banner = finalBanner;
      updates.bannerUrl = finalBanner;
    }

    const updated = await storeRepo.update(targetStore.id, updates);

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Gagal memperbarui profil toko di Supabase." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Profil toko berhasil diperbarui!",
      store: updated,
    });
  } catch (error: any) {
    console.error("[API /api/seller/store PATCH] Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}
