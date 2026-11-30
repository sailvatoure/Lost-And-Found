import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export const fieldControlClass =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-[0_1px_2px_rgba(37,37,37,0.04)] outline-none transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:opacity-60";

export const fieldTextareaClass = cn(
  fieldControlClass,
  "h-auto min-h-28 resize-y py-2 leading-relaxed",
);

interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}

/** Consistent label, hint, and error layout for every form control. */
export function FormField({
  id,
  label,
  hint,
  error,
  required = false,
  optional = false,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label
          htmlFor={id}
          className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-destructive" aria-hidden>
              *
            </span>
          )}
        </label>
        {optional && (
          <span className="text-[11px] text-muted-foreground">Opsional</span>
        )}
      </div>

      {children}

      {error ? (
        <p
          id={`${id}-error`}
          className="mt-1.5 flex items-start gap-1 text-xs leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p
          id={`${id}-hint`}
          className="mt-1.5 text-xs leading-relaxed text-muted-foreground"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function controlAria(
  id: string,
  error?: string,
  hint?: string,
): { "aria-invalid"?: boolean; "aria-describedby"?: string } {
  const describedBy = [
    !error && hint ? `${id}-hint` : null,
    error ? `${id}-error` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
  };
}
