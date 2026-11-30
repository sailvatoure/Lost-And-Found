import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SearchInputProps {
  name?: string;
  defaultValue?: string;
  placeholder?: string;
  label?: string;
  id?: string;
  size?: "default" | "lg";
  /**
   * Reserve space on the right for an action positioned by the parent, such as
   * a submit button. Disable for inputs that stand alone.
   */
  trailing?: boolean;
  className?: string;
  inputClassName?: string;
}

/**
 * Accessible search field with a leading icon. Used by `SearchBar` and the
 * catalogue filter panel so every search surface behaves the same way.
 */
export function SearchInput({
  name = "q",
  defaultValue,
  placeholder = "Cari barang, misalnya dompet, laptop, atau kartu identitas",
  label = "Cari barang temuan",
  id,
  size = "default",
  trailing = false,
  className,
  inputClassName,
}: SearchInputProps) {
  const large = size === "lg";

  return (
    <div className={cn("relative", className)}>
      <Search
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
          large ? "left-4 size-5" : "left-3.5 size-4",
        )}
      />
      <Input
        id={id}
        type="search"
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        aria-label={label}
        className={cn(
          "rounded-xl border-border bg-card text-sm shadow-[0_1px_2px_rgba(37,37,37,0.04)] placeholder:text-muted-foreground/80",
          large ? "h-14 pl-12 text-sm sm:text-base" : "h-12 pl-10",
          trailing
            ? large
              ? "pr-16 sm:pr-28"
              : "pr-24"
            : large
              ? "pr-5"
              : "pr-4",
          inputClassName,
        )}
      />
    </div>
  );
}
