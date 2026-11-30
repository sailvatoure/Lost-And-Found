"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";

import { logoutAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

type LogoutButtonVariant = "default" | "outline" | "ghost" | "secondary";
type LogoutButtonSize = "default" | "sm" | "lg" | "icon";

interface LogoutButtonProps {
  className?: string;
  variant?: LogoutButtonVariant;
  size?: LogoutButtonSize;
  label?: string;
  /** Runs before the action, e.g. to close a mobile drawer. */
  onBeforeSignOut?: () => void;
}

export function LogoutButton({
  className,
  variant = "outline",
  size = "default",
  label = "Keluar",
  onBeforeSignOut,
}: LogoutButtonProps) {
  const [pending, startTransition] = useTransition();

  function signOut() {
    onBeforeSignOut?.();
    startTransition(async () => {
      await logoutAction();
    });
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={signOut}
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? (
        <Spinner className="size-4" />
      ) : (
        <LogOut className="size-4" aria-hidden />
      )}
      {pending ? "Mengakhiri sesi…" : label}
    </Button>
  );
}

interface LogoutNavItemProps {
  className?: string;
  onNavigate?: () => void;
}

/** Logout entry that matches the sidebar navigation item rhythm. */
export function LogoutNavItem({ className, onNavigate }: LogoutNavItemProps) {
  const [pending, startTransition] = useTransition();

  function signOut() {
    onNavigate?.();
    startTransition(async () => {
      await logoutAction();
    });
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      aria-busy={pending}
      className={cn(
        "group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground transition-colors hover:bg-[#fdecea] hover:text-[#b42318] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-70",
        className,
      )}
    >
      {pending ? (
        <Spinner className="size-4 shrink-0" />
      ) : (
        <LogOut className="size-4 shrink-0" aria-hidden />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">
          {pending ? "Mengakhiri sesi…" : "Logout"}
        </span>
        <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
          Akhiri sesi admin
        </span>
      </span>
    </button>
  );
}
