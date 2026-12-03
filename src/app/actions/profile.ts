"use server";

import { userRepo } from "@/lib/supabase-db";
import { cookies } from "next/headers";
import { sanitizeAvatarForCookie, isExplicitAdminEmail } from "@/lib/auth/roles";
import { verifySession, signSession } from "@/lib/auth/security";

export interface UpdateProfileInput {
  email?: string;
  name?: string;
  avatar?: string;
  location?: string;
  language?: string;
  tuningPreference?: string;
  gear?: string;
}

export async function updateUserProfile(data: UpdateProfileInput) {
  try {
    const cookieStore = await cookies();
    let currentSession: any = null;

    const rawSession = cookieStore.get("tonalzone_session")?.value;
    if (rawSession) {
      currentSession = verifySession(rawSession);
    }

    if (!currentSession?.email) {
      return { success: false, error: "Sesi autentikasi tidak valid. Silakan masuk kembali." };
    }

    const email = String(currentSession.email).trim().toLowerCase();

    // 1. Update in Supabase Database directly
    let dbUser = await userRepo.findByEmail(email);

    if (dbUser) {
      dbUser = await userRepo.update(email, {
        name: data.name !== undefined ? data.name : dbUser.name || undefined,
        avatar: data.avatar !== undefined ? data.avatar : dbUser.avatar || undefined,
        location: data.location !== undefined ? data.location : dbUser.location || undefined,
        language: data.language !== undefined ? data.language : dbUser.language || undefined,
        tuningPreference: data.tuningPreference !== undefined ? data.tuningPreference : dbUser.tuningPreference || undefined,
      });
    } else {
      dbUser = await userRepo.upsert({
        email,
        name: data.name || email.split("@")[0],
        avatar: data.avatar || "/placeholder.svg",
        location: data.location || "Indonesia",
        language: data.language || "id",
        tuningPreference: data.tuningPreference || "Reference / Neutral",
        role: isExplicitAdminEmail(email) ? "ADMIN" : email.endsWith("@tonalzone.id") ? "SELLER" : "BUYER",
      });
    }

    const resolvedAvatar = data.avatar ?? dbUser?.avatar ?? currentSession?.avatar ?? "/placeholder.svg";

    const isUserSeller = dbUser?.role === "SELLER" || dbUser?.store?.status === "APPROVED" || email.endsWith("@tonalzone.id") || email === "valenandrasatya@gmail.com" || email === "seller@soundstage.id";

    // 2. Build updated session payload with safe avatar for cookie storage
    const updatedSession = {
      id: dbUser?.id || currentSession?.id || "usr-" + Date.now(),
      name: data.name ?? dbUser?.name ?? currentSession?.name ?? email.split("@")[0],
      email,
      avatar: sanitizeAvatarForCookie(resolvedAvatar),
      role: dbUser?.role || (isUserSeller ? "SELLER" : "BUYER"),
      isSeller: isUserSeller,
      sellerStatus: dbUser?.store?.status || (isUserSeller ? "APPROVED" : "NONE"),
      storeId: dbUser?.store?.id || currentSession?.storeId || null,
      storeName: dbUser?.store?.storeName || currentSession?.storeName || null,
      storeType: dbUser?.store?.storeType || currentSession?.storeType || null,
      brandName: dbUser?.store?.brandName || currentSession?.brandName || null,
      tuning: data.tuningPreference ?? dbUser?.tuningPreference ?? currentSession?.tuning ?? "Reference / Neutral",
      gear: data.gear ?? currentSession?.gear ?? "Dedicated DAC/AMP",
      location: data.location ?? dbUser?.location ?? currentSession?.location ?? "Indonesia",
      language: data.language ?? dbUser?.language ?? currentSession?.language ?? "id",
    };

    // 3. Persist to server cookies for SSR and middleware (compact, signed with HMAC)
    const signedToken = signSession(updatedSession);
    cookieStore.set("tonalzone_session", encodeURIComponent(signedToken), {
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    return {
      success: true,
      message: "Profil dan foto berhasil diperbarui!",
      user: {
        ...updatedSession,
        avatar: resolvedAvatar,
      },
    };
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Gagal memperbarui profil pengguna.";
    console.error("updateUserProfile error:", error);
    return { success: false, error: errorMsg };
  }
}
