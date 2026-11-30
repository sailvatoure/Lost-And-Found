import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type StatTone = "pink" | "blue" | "green" | "amber";

const toneClasses: Record<StatTone, string> = {
  pink: "bg-[#fff1f8] text-[#b4266b] ring-[#f8d3e7]",
  blue: "bg-[#eaf3fb] text-[#205a8a] ring-[#c7dff3]",
  green: "bg-[#e8f5ee] text-[#1f7a4d] ring-[#bfe3ce]",
  amber: "bg-[#fff6e5] text-[#8a5a00] ring-[#f0ddb7]",
};

interface AdminStatCardProps {
  label: string;
  value: number | string;
  hint?: string;
  icon: LucideIcon;
  tone?: StatTone;
  /** When provided the whole card becomes a link to the related page. */
  href?: string;
}

export function AdminStatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "pink",
  href,
}: AdminStatCardProps) {
  const classes = cn(
    "rounded-xl border border-border bg-card p-4 sm:p-5",
    href &&
      "group block transition-colors hover:border-[#f8d3e7] hover:bg-[#fff8fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
  );

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg ring-1",
            toneClasses[tone],
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p className="mt-2 font-heading text-2xl font-semibold">{value}</p>
      {hint && (
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {hint}
        </p>
      )}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {body}
        <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary-strong">
          Lihat
          <ArrowUpRight
            className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      </Link>
    );
  }

  return <div className={classes}>{body}</div>;
}
