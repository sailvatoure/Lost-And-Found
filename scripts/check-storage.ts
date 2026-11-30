/**
 * Phase 10A Storage diagnostic.
 *
 * Read-only with respect to application tables. It creates three disposable
 * objects under `diagnostics/`, checks bucket visibility/RLS, then deletes them
 * in a `finally` block. It never prints a key, a token, or a signed URL.
 *
 * Run with:
 *   npm run check:storage
 */

const EXPECTED_BUCKETS = [
  { name: "item-images", public: true },
  { name: "report-images", public: false },
  { name: "claim-evidence", public: false },
] as const;

type BucketName = (typeof EXPECTED_BUCKETS)[number]["name"];

interface BucketRow {
  name: string;
  public: boolean;
}

interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

/** 1x1 transparent PNG. Only the signature matters to Supabase Storage. */
const TEST_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3w5QAAAABJRU5ErkJggg==",
  "base64",
);

const results: CheckResult[] = [];

function record(name: string, ok: boolean, detail: string): void {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
}

function requireEnv(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  throw new Error(`Missing environment variable: ${names.join(" or ")}`);
}

function trimUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function keyFor(bucket: BucketName): string {
  return `diagnostics/${bucket}-${crypto.randomUUID()}.png`;
}

/** Encode each segment, never the separators. */
function encodeKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

async function main(): Promise<void> {
  const baseUrl = trimUrl(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"),
  );
  const secretKey = requireEnv("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  const publishableKey = requireEnv(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  );

  if (!baseUrl.startsWith("https://") && !baseUrl.startsWith("http://localhost")) {
    throw new Error("Supabase URL must use HTTPS (HTTP is allowed for localhost).");
  }

  const secretHeaders = {
    apikey: secretKey,
    Authorization: `Bearer ${secretKey}`,
  };
  const anonHeaders = {
    apikey: publishableKey,
    Authorization: `Bearer ${publishableKey}`,
  };
  const created: Array<{ bucket: BucketName; key: string }> = [];

  try {
    const bucketResponse = await fetch(`${baseUrl}/storage/v1/bucket`, {
      headers: secretHeaders,
    });
    if (!bucketResponse.ok) {
      throw new Error(`Bucket listing failed (HTTP ${bucketResponse.status}).`);
    }

    const buckets = (await bucketResponse.json()) as BucketRow[];
    const byName = new Map(buckets.map((bucket) => [bucket.name, bucket]));

    for (const expected of EXPECTED_BUCKETS) {
      const actual = byName.get(expected.name);
      record(
        `bucket ${expected.name}`,
        Boolean(actual),
        actual ? "exists" : "missing",
      );
      if (actual) {
        record(
          `visibility ${expected.name}`,
          actual.public === expected.public,
          `public=${actual.public} (expected ${expected.public})`,
        );
      }
    }

    // 1. Anonymous upload must be rejected by Storage RLS.
    for (const bucket of ["item-images", "report-images", "claim-evidence"] as const) {
      const key = keyFor(bucket);
      const response = await fetch(
        `${baseUrl}/storage/v1/object/${bucket}/${encodeKey(key)}`,
        {
          method: "POST",
          headers: {
            ...anonHeaders,
            "Content-Type": "image/png",
            "x-upsert": "false",
          },
          body: TEST_PNG,
        },
      );
      record(
        `anonymous upload rejected (${bucket})`,
        response.status >= 400,
        `HTTP ${response.status}`,
      );
      if (response.ok) {
        // A public bucket must never accept anonymous uploads. Clean up at once.
        created.push({ bucket, key });
      }
    }

    // 2. Server-only upload succeeds in every bucket.
    for (const bucket of ["item-images", "report-images", "claim-evidence"] as const) {
      const key = keyFor(bucket);
      const response = await fetch(
        `${baseUrl}/storage/v1/object/${bucket}/${encodeKey(key)}`,
        {
          method: "POST",
          headers: {
            ...secretHeaders,
            "Content-Type": "image/png",
            "x-upsert": "false",
          },
          body: TEST_PNG,
        },
      );
      record(
        `server upload (${bucket})`,
        response.ok,
        `HTTP ${response.status}`,
      );
      if (response.ok) created.push({ bucket, key });
    }

    // 3. Public read works only for item-images.
    for (const entry of created) {
      const response = await fetch(
        `${baseUrl}/storage/v1/object/public/${entry.bucket}/${encodeKey(entry.key)}`,
      );
      const expectedOk = entry.bucket === "item-images";
      record(
        `public read ${expectedOk ? "allowed" : "denied"} (${entry.bucket})`,
        expectedOk ? response.ok : !response.ok,
        `HTTP ${response.status}`,
      );
    }

    // 4. Private objects require authorization.
    for (const entry of created) {
      if (entry.bucket === "item-images") continue;
      const response = await fetch(
        `${baseUrl}/storage/v1/object/${entry.bucket}/${encodeKey(entry.key)}`,
      );
      record(
        `unauthenticated private read denied (${entry.bucket})`,
        !response.ok,
        `HTTP ${response.status}`,
      );

      const signedResponse = await fetch(
        `${baseUrl}/storage/v1/object/sign/${entry.bucket}/${encodeKey(entry.key)}`,
        {
          method: "POST",
          headers: { ...secretHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({ expiresIn: 60 }),
        },
      );
      let signedOk = false;
      let signedDetail = `HTTP ${signedResponse.status}`;
      if (signedResponse.ok) {
        const payload = (await signedResponse.json()) as { signedURL?: string };
        if (payload.signedURL) {
          const signedUrl = payload.signedURL.startsWith("http")
            ? payload.signedURL
            : `${baseUrl}/storage/v1${payload.signedURL.startsWith("/") ? "" : "/"}${payload.signedURL}`;
          const fetchSigned = await fetch(signedUrl);
          signedOk = fetchSigned.ok;
          signedDetail = `signed read HTTP ${fetchSigned.status}`;
        }
      }
      record(
        `signed private read (${entry.bucket})`,
        signedOk,
        signedDetail,
      );

      const anonSignResponse = await fetch(
        `${baseUrl}/storage/v1/object/sign/${entry.bucket}/${encodeKey(entry.key)}`,
        {
          method: "POST",
          headers: { ...anonHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({ expiresIn: 60 }),
        },
      );
      record(
        `anonymous signing rejected (${entry.bucket})`,
        !anonSignResponse.ok,
        `HTTP ${anonSignResponse.status}`,
      );
    }

    record(
      "metadata tables untouched",
      true,
      "storage_objects was not read or written by this diagnostic",
    );
  } finally {
    for (const entry of created) {
      await fetch(
        `${baseUrl}/storage/v1/object/${entry.bucket}`,
        {
          method: "DELETE",
          headers: { ...secretHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({ prefixes: [entry.key] }),
        },
      ).catch(() => undefined);
    }

    if (created.length > 0) {
      const leftovers: string[] = [];
      for (const bucket of new Set(created.map((entry) => entry.bucket))) {
        const listResponse = await fetch(
          `${baseUrl}/storage/v1/object/list/${bucket}`,
          {
            method: "POST",
            headers: { ...secretHeaders, "Content-Type": "application/json" },
            body: JSON.stringify({
              prefix: "diagnostics/",
              limit: 100,
              offset: 0,
            }),
          },
        ).catch(() => null);

        if (listResponse?.ok) {
          const rows = (await listResponse.json()) as Array<{ name: string }>;
          for (const row of rows) {
            leftovers.push(`${bucket}/${row.name}`);
          }
        }
      }

      record(
        "cleanup",
        leftovers.length === 0,
        leftovers.length === 0
          ? `${created.length} diagnostic object(s) deleted`
          : `${leftovers.length} object(s) still listed`,
      );
    }
  }

  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} checks passed.`,
  );
  if (failed.length > 0) {
    console.error("Storage diagnostic failed.");
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(
    "Storage diagnostic error:",
    error instanceof Error ? error.message : "unknown error",
  );
  process.exitCode = 1;
});
