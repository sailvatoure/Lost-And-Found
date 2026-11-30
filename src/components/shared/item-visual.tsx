"use client";

import Image from "next/image";
import { useState } from "react";

import { CategoryIcon, categoryVisuals } from "@/components/shared/category-icon";
import { cn } from "@/lib/utils";
import type { ItemCategory } from "@/types";

interface ItemVisualProps {
  category: ItemCategory;
  code?: string;
  /** Photo uploaded with the source report, when available. */
  imageUrl?: string | null;
  alt?: string;
  className?: string;
}

/**
 * Item thumbnail: shows the uploaded photo when one exists, otherwise a
 * category-coloured placeholder so the catalogue stays scannable.
 *
 * The public media route answers `404` when an item has no approved photo, so a
 * failed load falls back to the same placeholder instead of leaving a broken
 * image in the card.
 */
export function ItemVisual({
  category,
  code,
  imageUrl,
  alt,
  className,
}: ItemVisualProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl;

  if (imageUrl && showImage) {
    return (
      <div
        className={cn(
          "relative aspect-4/3 w-full overflow-hidden bg-muted",
          className,
        )}
      >
        <Image
          src={imageUrl}
          alt={alt ?? `Foto barang${code ? ` ${code}` : ""}`}
          fill
          unoptimized
          sizes="(max-width: 768px) 100vw, 480px"
          className="object-cover"
          onError={() => setFailedUrl(imageUrl)}
        />
        {code && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/85 px-2.5 py-1 font-mono text-[10px] font-medium tracking-wide text-foreground/80 ring-1 ring-black/5 backdrop-blur-sm">
            {code}
          </span>
        )}
      </div>
    );
  }

  const visual = categoryVisuals[category];

  return (
    <div
      className={cn(
        "relative flex aspect-4/3 w-full items-center justify-center overflow-hidden",
        visual.surface,
        className,
      )}
      aria-hidden
    >
      <span
        className={cn(
          "absolute -top-10 -right-8 size-32 rounded-full border opacity-70",
          visual.ring,
        )}
      />
      <span
        className={cn(
          "absolute -bottom-12 -left-10 size-36 rounded-full border opacity-50",
          visual.ring,
        )}
      />
      <CategoryIcon category={category} className={cn("size-14", visual.ink)} />
      {code && (
        <span className="absolute bottom-3 left-3 rounded-full bg-white/85 px-2.5 py-1 font-mono text-[10px] font-medium tracking-wide text-foreground/80 ring-1 ring-black/5 backdrop-blur-sm">
          {code}
        </span>
      )}
    </div>
  );
}
