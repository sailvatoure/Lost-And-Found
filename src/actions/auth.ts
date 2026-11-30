"use server";

import { redirect } from "next/navigation";

import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isEmail } from "@/lib/validation";

export interface AdminLoginState {
  /** Form-level error, shown above the fields. */
  message?: string;
  fieldErrors?: {
    email?: string;
    password?: string;
  };
}

const INVALID_CREDENTIALS = "Email atau kata sandi tidak cocok.";
const NOT_ADMIN = "Akun ini tidak memiliki akses ke portal admin.";
const NOT_CONFIGURED = "Autentikasi Supabase belum dikonfigurasi di server.";

/**
 * Admin sign-in.
 *
 * The role check happens on the server, against `public.profiles`, after the
 * password grant succeeds. A valid non-admin account is signed out again so it
 * never keeps a session that could be mistaken for an admin session.
 *
 * On success this throws Next.js's redirect signal and navigates to the
 * dashboard. Only failures return a value.
 */
export async function loginAction(
  _previousState: AdminLoginState,
  formData: FormData,
): Promise<AdminLoginState> {
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");

  const email = typeof emailValue === "string" ? emailValue.trim() : "";
  const password = typeof passwordValue === "string" ? passwordValue : "";

  const fieldErrors: NonNullable<AdminLoginState["fieldErrors"]> = {};

  if (!email) {
    fieldErrors.email = "Email wajib diisi.";
  } else if (!isEmail(email)) {
    fieldErrors.email = "Masukkan alamat email yang valid.";
  }

  if (!password) {
    fieldErrors.password = "Kata sandi wajib diisi.";
  } else if (password.length < 6) {
    fieldErrors.password = "Kata sandi minimal 6 karakter.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      message: "Periksa kembali data yang Anda masukkan.",
      fieldErrors,
    };
  }

  let supabase;

  try {
    supabase = await createSupabaseServerClient();
  } catch (error) {
    logSupabaseError("admin login configuration", error);
    return { message: NOT_CONFIGURED };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    // Generic message on purpose: do not reveal whether the email exists.
    // Only unexpected failures are logged.
    if (
      error &&
      error.code !== "invalid_credentials" &&
      error.code !== "email_not_confirmed"
    ) {
      logSupabaseError("admin login", error);
    }

    return { message: INVALID_CREDENTIALS };
  }

  // Server-side authorization: read the trusted profile row, not a client value.
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    logSupabaseError("admin role lookup", profileError);
  }

  const profile = profileData as { id: string; role: string } | null;

  if (profileError || !profile || profile.role !== "admin") {
    // Never leave a non-admin session active after a rejected login.
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      logSupabaseError("non-admin sign out", signOutError);
    }

    return { message: NOT_ADMIN };
  }

  redirect("/admin/dashboard");
}

/**
 * Server-side sign-out. `signOut()` revokes the refresh token and clears the
 * auth cookies through the `@supabase/ssr` cookie adapter. The redirect runs
 * after the sign-out attempt so the user always leaves the admin panel.
 */
export async function logoutAction(): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      logSupabaseError("admin logout", error);
    }
  } catch (error) {
    logSupabaseError("admin logout", error);
  }

  redirect("/admin/login?status=logout");
}
