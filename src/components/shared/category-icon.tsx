import type { ItemCategory } from "@/types";

import {
  Backpack,
  BookOpen,
  IdCard,
  KeyRound,
  Laptop,
  Package,
  Shirt,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export const categoryIcons: Record<ItemCategory, LucideIcon> = {
  elektronik: Laptop,
  dokumen: IdCard,
  tas: Backpack,
  buku: BookOpen,
  pakaian: Shirt,
  aksesori: Wallet,
  kunci: KeyRound,
  lainnya: Package,
};

/**
 * Tinted surfaces per category. Fully written class strings keep Tailwind's
 * scanner happy. Colours are chosen to stay legible at small sizes.
 */
export const categoryVisuals: Record<
  ItemCategory,
  { surface: string; ink: string; ring: string }
> = {
  elektronik: {
    surface: "bg-[#eaf3fb]",
    ink: "text-[#205a8a]",
    ring: "ring-[#c7dff3]",
  },
  dokumen: {
    surface: "bg-[#fff6e5]",
    ink: "text-[#8a5a00]",
    ring: "ring-[#f0ddb7]",
  },
  tas: {
    surface: "bg-[#fff1f8]",
    ink: "text-[#b4266b]",
    ring: "ring-[#f8d3e7]",
  },
  buku: {
    surface: "bg-[#edf7f1]",
    ink: "text-[#1f7a4d]",
    ring: "ring-[#c9e6d5]",
  },
  pakaian: {
    surface: "bg-[#f3f0ff]",
    ink: "text-[#5b4b9b]",
    ring: "ring-[#dcd4f7]",
  },
  aksesori: {
    surface: "bg-[#fff3ec]",
    ink: "text-[#a34a1e]",
    ring: "ring-[#f6d8c5]",
  },
  kunci: {
    surface: "bg-[#f2f4f7]",
    ink: "text-[#44546a]",
    ring: "ring-[#dbe1e9]",
  },
  lainnya: {
    surface: "bg-[#f7f5f0]",
    ink: "text-[#5f5a50]",
    ring: "ring-[#e6e1d6]",
  },
};

interface CategoryIconProps {
  category: ItemCategory;
  className?: string;
}

export function CategoryIcon({ category, className }: CategoryIconProps) {
  const Icon = categoryIcons[category];
  return <Icon className={className} aria-hidden />;
}
