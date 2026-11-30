import { Search } from "lucide-react";

import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SearchBarProps {
  /** Route that receives the GET submission, e.g. `/catalog`. */
  action: string;
  /** Query parameter name. Defaults to `q`. */
  name?: string;
  defaultValue?: string;
  placeholder?: string;
  label?: string;
  /** Extra values that must survive the submission, such as a category. */
  hiddenFields?: Record<string, string | undefined>;
  size?: "default" | "lg";
  className?: string;
}

/**
 * Progressive-enhancement search form: it works without JavaScript because it
 * submits a normal GET request.
 */
export function SearchBar({
  action,
  name = "q",
  defaultValue,
  placeholder = "Cari barang, misalnya dompet, laptop, atau kartu identitas",
  label = "Cari barang temuan",
  hiddenFields,
  size = "default",
  className,
}: SearchBarProps) {
  const large = size === "lg";

  return (
    <form
      action={action}
      method="get"
      role="search"
      className={cn("relative", className)}
    >
      {hiddenFields &&
        Object.entries(hiddenFields)
          .filter(([, value]) => Boolean(value))
          .map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))}

      <SearchInput
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        label={label}
        size={size}
        trailing
      />

      <Button
        type="submit"
        size={large ? "default" : "sm"}
        aria-label={large ? "Cari" : undefined}
        className={cn(
          "absolute rounded-lg",
          large
            ? "top-2 right-2 h-10 px-4 sm:px-5"
            : "top-1.5 right-1.5 h-9 px-4",
        )}
      >
        {large ? (
          <>
            <Search className="size-4 sm:hidden" aria-hidden />
            <span className="hidden sm:inline">Cari</span>
          </>
        ) : (
          "Cari"
        )}
      </Button>
    </form>
  );
}
