import { cn } from "@/lib/utils";

/** Initials for the signed-in admin, derived from the trusted profile name. */
export function getAdminInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "AD";

  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

interface AdminAvatarProps {
  fullName: string;
  className?: string;
}

/** Initial-based avatar used in the sidebar, mobile drawer, and topbar. */
export function AdminAvatar({ fullName, className }: AdminAvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground ring-1 ring-primary/50",
        className,
      )}
    >
      {getAdminInitials(fullName)}
    </span>
  );
}

interface AdminProfileCardProps {
  fullName: string;
  email?: string | null;
  className?: string;
}

/** Identity card for the signed-in administrator. */
export function AdminProfileCard({
  fullName,
  email,
  className,
}: AdminProfileCardProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border border-sidebar-border bg-muted/40 p-3",
        className,
      )}
    >
      <AdminAvatar fullName={fullName} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-foreground">
          {fullName}
        </p>
        <p className="truncate text-[11px] text-muted-foreground">
          Administrator
        </p>
        {email && (
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
            {email}
          </p>
        )}
      </div>
      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary-strong uppercase ring-1 ring-[#f8d3e7]">
        Admin
      </span>
    </div>
  );
}
