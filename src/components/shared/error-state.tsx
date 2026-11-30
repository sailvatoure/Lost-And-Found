import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface ErrorStateProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function ErrorState({
  title = "Terjadi kesalahan",
  description = "Data belum dapat dimuat saat ini. Silakan coba beberapa saat lagi.",
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-14 text-center",
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-xl bg-[#fdecea] text-[#b42318]">
        <CircleAlert className="size-6" aria-hidden />
      </span>
      <h2 className="mt-4 font-heading text-base font-semibold">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
