"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CircleAlert, Eye, EyeOff, LogIn, ShieldCheck } from "lucide-react";

import { loginAction, type AdminLoginState } from "@/actions/auth";
import {
  controlAria,
  fieldControlClass,
  FormField,
} from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export function AdminLoginForm() {
  const [state, formAction, pending] = useActionState<AdminLoginState, FormData>(
    loginAction,
    {},
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const formErrorRef = useRef<HTMLDivElement>(null);

  const emailError = state.fieldErrors?.email;
  const passwordError = state.fieldErrors?.password;
  const formError = state.message;

  useEffect(() => {
    if (emailError) {
      emailRef.current?.focus();
    } else if (passwordError) {
      passwordRef.current?.focus();
    } else if (formError) {
      formErrorRef.current?.focus();
    }
  }, [emailError, passwordError, formError]);

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[0_18px_50px_rgba(37,37,37,0.08)] sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground ring-1 ring-[#f8d3e7]">
          <LogIn className="size-5" aria-hidden />
        </span>
        <span className="rounded-full border border-[#f8d3e7] bg-[#fff1f8] px-2.5 py-1 text-[10px] font-semibold tracking-wide text-primary-strong uppercase">
          Akses petugas
        </span>
      </div>

      <h1 className="mt-4 font-heading text-2xl font-semibold text-balance">
        Masuk ke portal admin
      </h1>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        Gunakan akun petugas layanan yang sudah diberi akses administrator.
      </p>

      {formError && (
        <div
          ref={formErrorRef}
          tabIndex={-1}
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#f5c6c0] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b42318] outline-none"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{formError}</p>
        </div>
      )}

      <form className="mt-5 space-y-4" action={formAction} noValidate>
        <FormField
          id="admin-email"
          label="Email petugas"
          required
          error={emailError}
        >
          <input
            ref={emailRef}
            id="admin-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="nama@lib.ugm.ac.id"
            value={email}
            disabled={pending}
            onChange={(event) => setEmail(event.target.value)}
            className={cn(fieldControlClass, "h-11")}
            {...controlAria("admin-email", emailError)}
          />
        </FormField>

        <FormField
          id="admin-password"
          label="Kata sandi"
          required
          error={passwordError}
        >
          <div className="relative">
            <input
              ref={passwordRef}
              id="admin-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Masukkan kata sandi"
              value={password}
              disabled={pending}
              onChange={(event) => setPassword(event.target.value)}
              className={cn(fieldControlClass, "h-11 pr-11")}
              {...controlAria("admin-password", passwordError)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              disabled={pending}
              aria-label={
                showPassword
                  ? "Sembunyikan kata sandi"
                  : "Tampilkan kata sandi"
              }
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>
        </FormField>

        <Button
          type="submit"
          className="h-11 w-full text-sm"
          disabled={pending}
          aria-busy={pending}
        >
          {pending ? (
            <>
              <Spinner className="size-4" />
              Memeriksa kredensial…
            </>
          ) : (
            <>
              Masuk ke dashboard
              <LogIn className="size-4" aria-hidden />
            </>
          )}
        </Button>
      </form>

      <div className="mt-5 flex items-start gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <p>
          Akun admin dibuat oleh supervisor. Tidak ada pendaftaran publik, dan
          peran tidak dapat diubah dari antarmuka ini.
        </p>
      </div>
    </div>
  );
}
