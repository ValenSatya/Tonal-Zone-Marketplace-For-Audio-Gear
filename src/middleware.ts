import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { evaluateRouteAccess, isExplicitAdminEmail, UserSessionPayload, sanitizeAvatarForCookie } from "@/lib/auth/roles";
import { verifySessionEdge } from "@/lib/auth/edge-session";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/icon") ||
    pathname.match(/\.(svg|png|jpg|jpeg|webp|ico|css|js|woff2|ttf|txt|csv|xlsx)$/)
  ) {
    return NextResponse.next();
  }

  let user: UserSessionPayload | null = null;
  let clearInvalidCookie = false;

  const sessionCookie = request.cookies.get("tonalzone_session")?.value;
  if (sessionCookie) {
    const parsed = await verifySessionEdge<UserSessionPayload>(sessionCookie);
    if (parsed && parsed.email) {
      user = {
        ...parsed,
        avatar: sanitizeAvatarForCookie(parsed.avatar),
      };
    } else {
      clearInvalidCookie = true;
    }
  }

  // Fallback check for Supabase auth cookie presence
  if (!user) {
    const supabaseAuthCookie = request.cookies
      .getAll()
      .find((c) => c.name.startsWith("sb-") && c.name.endsWith("-auth-token"));

    if (supabaseAuthCookie) {
      try {
        const raw = JSON.parse(supabaseAuthCookie.value);
        if (raw && (raw.user || raw.access_token)) {
          const u = raw.user || {};
          const meta = u.user_metadata || {};
          const email = u.email || "";
          if (email) {
            const isOwnerAdmin = isExplicitAdminEmail(email);
            user = {
              id: u.id || "supa-" + Date.now(),
              email,
              name: meta.full_name || meta.name || email.split("@")[0],
              role: isOwnerAdmin ? "ADMIN" : ((meta.role || "BUYER").toUpperCase() as UserSessionPayload["role"]),
              isSeller: isOwnerAdmin || meta.role === "SELLER" || meta.is_seller,
              sellerStatus: meta.seller_status || "NONE",
            };
          }
        }
      } catch {
        // Ignore malformed Supabase cookie
      }
    }
  }

  if (user && isExplicitAdminEmail(user.email)) {
    user.role = "ADMIN";
    user.isSeller = true;
  }

  const access = evaluateRouteAccess(pathname, user);
  if (!access.authorized && access.redirectUrl) {
    const redirectResponse = NextResponse.redirect(new URL(access.redirectUrl, request.url));
    if (clearInvalidCookie) {
      redirectResponse.cookies.delete("tonalzone_session");
    }
    return redirectResponse;
  }

  const response = NextResponse.next();
  if (clearInvalidCookie) {
    response.cookies.delete("tonalzone_session");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
