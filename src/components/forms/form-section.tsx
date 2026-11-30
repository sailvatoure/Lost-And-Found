import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface FormSectionProps {
  id: string;
  number: string;
  title: string;
  description?: string;
  icon: LucideIcon;
  children: ReactNode;
}

/** Numbered, titled block used by the multi-section report and claim forms. */
export function FormSection({
  id,
  number,
  title,
  description,
  icon: Icon,
  children,
}: FormSectionProps) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(37,37,37,0.04)] sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-4.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium text-muted-foreground/80">
            {number}
          </p>
          <h2
            id={`${id}-title`}
            className="mt-0.5 font-heading text-base font-semibold"
          >
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5">{children}</div>
    </section>
  );
}
