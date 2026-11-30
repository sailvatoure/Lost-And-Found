"use client";

import { usePathname } from "next/navigation";

import { adminNav } from "@/config/site";

export function AdminSectionTitle() {
  const pathname = usePathname();
  const current = adminNav.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

  return (
    <p className="truncate font-heading text-sm font-semibold">
      {current?.label ?? "Admin"}
    </p>
  );
}

export function AdminSectionTitleFallback() {
  return (
    <p className="truncate font-heading text-sm font-semibold">Portal Admin</p>
  );
}
