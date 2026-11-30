import { NextResponse } from "next/server";

import { getPublicItemStatus } from "@/services/supabase/public-catalog";
import { getStorageService } from "@/services/storage/server";
import { isStorageError } from "@/services/storage/storage-error";

function noStoreRedirect(url: string): NextResponse {
  const response = NextResponse.redirect(url, 302);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

function notFound(): NextResponse {
  const response = new NextResponse(null, { status: 404 });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

/**
 * Stable, same-origin URL for a public catalogue item image.
 *
 * The browser never receives the Supabase service key. The route checks that the
 * item is still in a public status through the anonymous client, then redirects
 * to the approved item photo in the public `item-images` bucket or, for legacy
 * rows, to a five-minute signed report photo. A stale item link therefore cannot
 * expose a picked-up or archived item.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ itemId: string }> },
): Promise<NextResponse> {
  const { itemId } = await context.params;

  try {
    const status = await getPublicItemStatus(itemId);
    if (!status) return notFound();

    const image = await getStorageService().resolvePublicItemImage({
      itemId,
      expiresIn: 300,
    });

    if (!image) return notFound();
    return noStoreRedirect(image.url);
  } catch (error) {
    if (isStorageError(error) && error.code !== "CONFIG") {
      console.error("[storage] item image route failed", {
        code: error.code,
        itemId,
      });
    }

    // Do not reveal whether the item exists, whether it has a photo, or
    // whether storage is configured.
    return notFound();
  }
}
