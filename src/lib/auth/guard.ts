import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifySession } from "@/lib/auth/security";
import { isExplicitAdminEmail, UserRole } from "@/lib/auth/roles";
import { userRepo, storeRepo, orderRepo, DbStore, DbOrder } from "@/lib/supabase-db";
import { createClient } from "@/lib/supabase/server";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isSeller: boolean;
  storeId?: string | null;
  storeName?: string | null;
}

/**
 * Resolves the currently authenticated user from signed cookie or Supabase Auth,
 * refreshing role and store ownership from the database.
 */
export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  try {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get("tonalzone_session")?.value;
    let payload = verifySession<{ id?: string; email?: string; name?: string; role?: UserRole; storeId?: string }>(rawCookie);

    if (!payload?.email) {
      try {
        const supabase = await createClient();
        const { data } = await supabase.auth.getUser();
        if (data?.user?.email) {
          payload = {
            id: data.user.id,
            email: data.user.email,
            name: data.user.user_metadata?.full_name || data.user.email.split("@")[0],
          };
        }
      } catch {
        // Supabase cookie unavailable
      }
    }

    if (!payload?.email) return null;

    const cleanEmail = payload.email.trim().toLowerCase();
    const dbUser = (await userRepo.findByEmail(cleanEmail)) || (payload.id ? await userRepo.findById(payload.id) : null);

    let role: UserRole = (dbUser?.role as UserRole) || payload.role || "BUYER";
    if (isExplicitAdminEmail(cleanEmail)) {
      role = "ADMIN";
    }

    const hasApprovedStore = dbUser?.store?.status === "APPROVED";
    const isSeller = role === "ADMIN" || role === "SELLER" || hasApprovedStore;
    if (hasApprovedStore && role === "BUYER") {
      role = "SELLER";
    }

    return {
      id: dbUser?.id || payload.id || `usr-${cleanEmail}`,
      email: cleanEmail,
      name: dbUser?.name || payload.name || cleanEmail.split("@")[0],
      role,
      isSeller,
      storeId: dbUser?.store?.id || payload.storeId || null,
      storeName: dbUser?.store?.storeName || null,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<{ user: AuthenticatedUser; error?: never } | { user?: never; error: NextResponse }> {
  const user = await getSessionUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { success: false, error: "Autentikasi diperlukan. Silakan login terlebih dahulu." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<{ user: AuthenticatedUser; error?: never } | { user?: never; error: NextResponse }> {
  const auth = await requireAuth();
  if (auth.error) return auth;

  const { user } = auth;
  const isAllowed =
    allowedRoles.includes(user.role) ||
    user.role === "ADMIN" ||
    (allowedRoles.includes("SELLER") && user.isSeller);

  if (!isAllowed) {
    return {
      error: NextResponse.json(
        { success: false, error: "Akses ditolak. Anda tidak memiliki izin untuk aksi ini." },
        { status: 403 }
      ),
    };
  }

  return { user };
}

export async function requireSellerStore(
  request?: Request,
  explicit?: { storeId?: string | null; email?: string | null }
): Promise<
  | { user: AuthenticatedUser; store: DbStore; error?: never }
  | { user?: never; store?: never; error: NextResponse }
> {
  const auth = await requireRole(["SELLER"]);
  if (auth.error) return auth;

  const { user } = auth;
  let store: DbStore | null = null;

  // Only ADMIN may target an arbitrary store via query/body parameters
  if (user.role === "ADMIN") {
    const urlParams = request ? new URL(request.url).searchParams : null;
    const targetStoreId = explicit?.storeId || urlParams?.get("storeId");
    const targetEmail = explicit?.email || urlParams?.get("email") || urlParams?.get("sellerEmail");

    if (targetStoreId) {
      store =
        (await storeRepo.findById(targetStoreId)) ||
        (await storeRepo.findByUserId(targetStoreId)) ||
        (await storeRepo.findByName(targetStoreId));
    }
    if (!store && targetEmail) {
      const targetUser = await userRepo.findByEmail(targetEmail);
      store = targetUser?.store || (targetUser?.id ? await storeRepo.findByUserId(targetUser.id) : null);
    }
  }

  if (!store && user.storeId) {
    store = await storeRepo.findById(user.storeId);
  }
  if (!store && user.id) {
    store = await storeRepo.findByUserId(user.id);
  }
  if (!store && user.role === "ADMIN") {
    store = await storeRepo.findById("store-moondrop-official");
  }

  if (!store) {
    return {
      error: NextResponse.json(
        { success: false, error: "Toko seller tidak ditemukan untuk akun Anda." },
        { status: 403 }
      ),
    };
  }

  return { user, store };
}

export function canAccessOrder(
  user: AuthenticatedUser,
  order: Pick<DbOrder, "buyerId" | "buyerEmail" | "storeId">,
  mode: "buyer" | "seller" | "either" = "either"
): boolean {
  if (user.role === "ADMIN") return true;

  const userEmail = user.email.trim().toLowerCase();
  const isBuyer =
    order.buyerEmail?.trim().toLowerCase() === userEmail ||
    (Boolean(user.id) && order.buyerId === user.id);
  const isSeller = Boolean(user.storeId && order.storeId === user.storeId);

  if (mode === "buyer") return isBuyer;
  if (mode === "seller") return isSeller;
  return isBuyer || isSeller;
}

export async function requireOrderAccess(
  orderId: string,
  mode: "buyer" | "seller" | "either" = "either"
): Promise<
  | { user: AuthenticatedUser; order: DbOrder; error?: never }
  | { user?: never; order?: never; error: NextResponse }
> {
  const auth = await requireAuth();
  if (auth.error) return auth;

  const order = await orderRepo.findById(orderId);
  if (!order) {
    return {
      error: NextResponse.json(
        { success: false, error: `Pesanan #${orderId} tidak ditemukan.` },
        { status: 404 }
      ),
    };
  }

  if (!canAccessOrder(auth.user, order, mode)) {
    return {
      error: NextResponse.json(
        { success: false, error: "Akses ditolak. Anda tidak berhak mengakses pesanan ini." },
        { status: 403 }
      ),
    };
  }

  return { user: auth.user, order };
}
