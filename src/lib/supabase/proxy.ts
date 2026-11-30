import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabasePublicConfig, isSupabaseConfigured } from "@/lib/supabase/config";
import { logSupabaseError } from "@/lib/supabase/errors";

export interface SupabaseSessionOptions {
  /**
   * Require a verified profile with `role = 'admin'`. Used for admin page
   * requests so protected markup is never streamed to an anonymous visitor.
   * The layout and each page still re-check authorization independently.
   */
  requireAdmin?: boolean;
}

function loginRedirect(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = "";

  const response = NextResponse.redirect(url);
  response.headers.set(
    "Cache-Control",
    "private, no-store, max-age=0, must-revalidate",
  );
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

/**
 * Refreshes the Supabase auth cookies for an incoming request and optionally
 * enforces the admin role for admin pages.
 *
 * Called from `src/proxy.ts`. Next.js 16 renamed Middleware to Proxy; the proxy
 * runs on the Node.js runtime. It must not be used as the only authorization
 * check: pages, Server Actions and Route Handlers re-verify the session next to
 * the data they read.
 *
 * When Supabase is not configured the request is passed through unchanged so
 * the public app keeps working. Admin pages redirect to login in that case
 * because no real admin session can exist.
 */
export async function updateSupabaseSession(
  request: NextRequest,
  options: SupabaseSessionOptions = {},
): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const requireAdmin = options.requireAdmin === true;

  if (!isSupabaseConfigured()) {
    return requireAdmin ? loginRedirect(request) : response;
  }

  try {
    const { url, publishableKey } = getSupabasePublicConfig();

    const supabase = createServerClient(url, publishableKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }

          // Rebuild the response so the updated request cookies are forwarded
          // to Server Components and Route Handlers.
          response = NextResponse.next({ request });

          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }

          // Auth cookies must never be cached by a CDN or shared proxy.
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    });

    const { error } = await supabase.auth.getClaims();

    if (error && error.name !== "AuthSessionMissingError") {
      logSupabaseError("proxy session refresh", error);
    }

    if (requireAdmin) {
      // getUser() validates the token with the Auth server, so a revoked
      // session cannot keep an admin page open until the JWT expires.
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        if (userError && userError.name !== "AuthSessionMissingError") {
          logSupabaseError("proxy admin session", userError);
        }
        return loginRedirect(request);
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userData.user.id)
        .maybeSingle();

      if (profileError) {
        logSupabaseError("proxy admin role lookup", profileError);
        return loginRedirect(request);
      }

      const role = (profile as { role?: string } | null)?.role;
      if (role !== "admin") {
        return loginRedirect(request);
      }
    }
  } catch (error) {
    // A broken refresh must not take down public pages. Admin pages fail
    // closed because no verified role could be read.
    logSupabaseError("proxy session refresh", error);
    if (requireAdmin) return loginRedirect(request);
  }

  return response;
}
