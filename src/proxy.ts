import type { NextRequest } from "next/server";

import { updateSupabaseSession } from "@/lib/supabase/proxy";

/**
 * Next.js 16 Proxy (formerly Middleware).
 *
 * It refreshes Supabase auth cookies on navigation and API requests, and it
 * rejects anonymous/non-admin requests for admin pages before any protected
 * markup can stream. Pages and Server Actions still re-check the session and
 * role next to the data they read; the proxy is defense in depth, not the only
 * authorization layer.
 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  return updateSupabaseSession(request, {
    requireAdmin: isProtectedAdminPage(pathname),
  });
}

/** Admin login stays public; every other /admin page requires a real admin. */
function isProtectedAdminPage(pathname: string): boolean {
  if (pathname === "/admin") return true;
  if (!pathname.startsWith("/admin/")) return false;
  return pathname !== "/admin/login";
}

export const config = {
  matcher: [
    // Skip static assets, generated metadata files, and the public media route
    // (which only performs a signed-URL redirect and needs no session).
    "/((?!api/media|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
