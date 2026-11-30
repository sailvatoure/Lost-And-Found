import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/supabase/config";
import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The narrow, trusted identity used by the admin panel.
 *
 * `role` is intentionally the literal "admin": this type can only be produced
 * after the database confirmed `profiles.role = 'admin'`. Client-supplied role
 * values are never accepted anywhere in this app.
 */
export interface AdminProfile {
  id: string;
  fullName: string;
  email: string | null;
  role: "admin";
}

interface ProfileRow {
  id: string;
  full_name: string;
  role: string;
}

/**
 * Resolves the current Supabase user and verifies the admin role on the server.
 *
 * Returns null for:
 * - no session or an invalid/revoked token,
 * - a missing profile row,
 * - a profile whose role is not exactly "admin",
 * - a failed profile read (fail closed).
 *
 * The `profiles` read relies on `profiles_select_own_or_admin`, so the caller's
 * publishable-key session can read its own row without a service-role key.
 *
 * `cache()` deduplicates the lookup across the layout, page and any other
 * server component in the same request.
 */
export const getAdminProfile = cache(
  async (): Promise<AdminProfile | null> => {
    if (!isSupabaseConfigured()) return null;

    const supabase = await createSupabaseServerClient();

    // getUser() validates the access token with the Auth server. It is slower
    // than reading the cookie, and that is intentional for an authorization
    // boundary: revoked or tampered sessions must not pass.
    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError) {
      // Anonymous visitors have no session; that is expected and not an error.
      if (userError.name !== "AuthSessionMissingError") {
        logSupabaseError("admin session validation", userError);
      }
      return null;
    }

    const user = userData.user;
    if (!user) return null;

    // RLS allows the signed-in user to read their own profile row. A visitor
    // profile (role = 'visitor') is rejected below.
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      logSupabaseError("admin profile lookup", error);
      return null;
    }

    const profile = data as ProfileRow | null;
    if (!profile || profile.role !== "admin") return null;

    return {
      id: profile.id,
      fullName: profile.full_name,
      email: user.email ?? null,
      role: "admin",
    };
  },
);

/**
 * Server-side page guard. Redirects to the login page unless the current
 * session belongs to a verified admin. Call this before reading admin data:
 * a layout guard alone can stream page content while it waits.
 */
export async function requireAdminProfile(): Promise<AdminProfile> {
  const profile = await getAdminProfile();

  if (!profile) {
    redirect("/admin/login");
  }

  return profile;
}

/**
 * Actor id for privileged server operations. Returns null unless the current
 * session belongs to a verified admin, so callers cannot accidentally treat a
 * visitor session as an administrator.
 */
export async function getAdminActorId(): Promise<string | null> {
  const profile = await getAdminProfile();
  return profile?.id ?? null;
}
