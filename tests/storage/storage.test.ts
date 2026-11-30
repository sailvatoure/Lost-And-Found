import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, before, beforeEach } from "node:test";

import { validateFile } from "../../src/services/storage/file-validation";
import { createStorageService } from "../../src/services/storage/storage-service";
import { StorageError } from "../../src/services/storage/storage-error";
import { createSupabaseStorageClient } from "../../src/services/storage/supabase-client";
import { STORAGE_BUCKETS } from "../../src/services/storage/types";

const SECRET = "test-secret";

interface FakeObject {
  body: Uint8Array;
  contentType: string;
}

interface FakeMetadataRow {
  [key: string]: unknown;
  id: string;
  report_id: string | null;
  item_id: string | null;
  claim_id: string | null;
  purpose: string;
  provider: string;
  bucket_name: string;
  object_key: string;
  file_size: number;
  content_type: string;
  checksum: string | null;
  created_at: string;
}

const state: {
  objects: Map<string, FakeObject>;
  metadata: FakeMetadataRow[];
  profiles: Map<string, string>;
  items: Map<string, { status: string; photo_path: string | null; report_id: string | null }>;
  failUpload: boolean;
  failMetadata: boolean;
  sequence: number;
} = {
  objects: new Map(),
  metadata: [],
  profiles: new Map(),
  items: new Map(),
  failUpload: false,
  failMetadata: false,
  sequence: 0,
};

function resetState(): void {
  state.objects.clear();
  state.metadata = [];
  state.profiles.clear();
  state.items.clear();
  state.failUpload = false;
  state.failMetadata = false;
  state.sequence = 0;
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function text(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { "Content-Type": "text/plain" });
  res.end(body);
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function addMetadata(
  input: Partial<FakeMetadataRow> &
    Pick<FakeMetadataRow, "bucket_name" | "object_key" | "purpose">,
): FakeMetadataRow {
  const row: FakeMetadataRow = {
    id: `meta_${++state.sequence}`,
    report_id: null,
    item_id: null,
    claim_id: null,
    provider: "supabase",
    file_size: 1,
    content_type: "image/png",
    checksum: null,
    created_at: new Date().toISOString(),
    ...input,
  };
  state.metadata.push(row);
  return row;
}

function matchesFilter(
  row: Record<string, unknown>,
  field: string,
  raw: string,
): boolean {
  if (raw.startsWith("eq.")) {
    return String(row[field] ?? "") === raw.slice(3);
  }

  if (raw.startsWith("like.")) {
    const pattern = raw.slice(5);
    if (pattern.endsWith("*")) {
      return String(row[field] ?? "").startsWith(pattern.slice(0, -1));
    }
    return String(row[field] ?? "") === pattern;
  }

  return true;
}

function filterRows(
  rows: FakeMetadataRow[],
  params: URLSearchParams,
): FakeMetadataRow[] {
  const skip = new Set(["select", "order", "limit", "offset"]);

  return rows.filter((row) => {
    for (const [field, value] of params.entries()) {
      if (skip.has(field)) continue;
      if (!matchesFilter(row, field, value)) return false;
    }
    return true;
  });
}

async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const path = decodeURIComponent(url.pathname);

  // Signed URLs are fetched by the browser without an apikey header.
  if (
    req.method === "GET" &&
    path.startsWith("/storage/v1/object/sign/")
  ) {
    const remainder = path.slice("/storage/v1/object/sign/".length);
    const [bucket, ...keyParts] = remainder.split("/");
    const key = keyParts.join("/");
    const expires = Number(url.searchParams.get("expires"));

    if (!expires || Date.now() > expires) {
      text(res, 403, "expired");
      return;
    }

    const object = state.objects.get(`${bucket}/${key}`);
    if (!object) {
      text(res, 404, "not found");
      return;
    }

    res.writeHead(200, { "Content-Type": object.contentType });
    res.end(Buffer.from(object.body));
    return;
  }

  // Public bucket objects are fetched without an apikey header. The catalogue
  // route uses HEAD to confirm a deterministic item photo exists.
  if (
    req.method === "HEAD" &&
    path.startsWith("/storage/v1/object/public/")
  ) {
    const remainder = path.slice("/storage/v1/object/public/".length);
    const [bucket, ...keyParts] = remainder.split("/");
    const key = keyParts.join("/");
    const object = state.objects.get(`${bucket}/${key}`);

    if (!object) {
      res.writeHead(404);
      res.end();
      return;
    }

    res.writeHead(200, {
      "Content-Type": object.contentType,
      "Content-Length": String(object.body.length),
    });
    res.end();
    return;
  }

  const apiKey = req.headers["apikey"];
  const authorization = req.headers["authorization"];
  if (apiKey !== SECRET || authorization !== `Bearer ${SECRET}`) {
    json(res, 401, { message: "unauthorized" });
    return;
  }

  if (req.method === "POST" && path.startsWith("/storage/v1/object/list/")) {
    const bucket = path.slice("/storage/v1/object/list/".length);
    const body = JSON.parse((await readBody(req)).toString() || "{}") as {
      prefix?: string;
      limit?: number;
      offset?: number;
    };
    const prefix = body.prefix ?? "";
    const limit = body.limit ?? 100;
    const offset = body.offset ?? 0;

    const keys = [...state.objects.keys()]
      .filter((key) => key.startsWith(`${bucket}/`))
      .map((key) => key.slice(bucket.length + 1))
      .filter((key) => key.startsWith(prefix))
      .sort();

    const page = keys.slice(offset, offset + limit).map((key) => ({
      name: key.slice(prefix.length),
      id: key,
      updated_at: new Date().toISOString(),
      metadata: {},
    }));

    json(res, 200, page);
    return;
  }

  if (req.method === "POST" && path.startsWith("/storage/v1/object/sign/")) {
    const remainder = path.slice("/storage/v1/object/sign/".length);
    const [bucket, ...keyParts] = remainder.split("/");
    const key = keyParts.join("/");
    const body = JSON.parse((await readBody(req)).toString() || "{}") as {
      expiresIn?: number;
    };

    if (!state.objects.has(`${bucket}/${key}`)) {
      json(res, 404, { message: "not found" });
      return;
    }

    const expiresIn = body.expiresIn ?? 60;
    json(res, 200, {
      signedURL: `/object/sign/${bucket}/${key}?token=test&expires=${Date.now() + expiresIn * 1000}`,
    });
    return;
  }

  if (req.method === "POST" && path === "/storage/v1/object/copy") {
    const body = JSON.parse((await readBody(req)).toString() || "{}") as {
      bucketId?: string;
      sourceKey?: string;
      destinationBucket?: string;
      destinationKey?: string;
    };

    const source = state.objects.get(
      `${body.bucketId ?? ""}/${body.sourceKey ?? ""}`,
    );

    if (!source || !body.destinationBucket || !body.destinationKey) {
      json(res, 404, { message: "not found" });
      return;
    }

    state.objects.set(`${body.destinationBucket}/${body.destinationKey}`, {
      body: source.body,
      contentType: source.contentType,
    });

    json(res, 200, {
      Key: `${body.destinationBucket}/${body.destinationKey}`,
      metadata: {
        size: source.body.length,
        mimetype: source.contentType,
      },
    });
    return;
  }

  if (req.method === "POST" && path.startsWith("/storage/v1/object/")) {
    if (state.failUpload) {
      json(res, 500, { message: "upload failed" });
      return;
    }

    const remainder = path.slice("/storage/v1/object/".length);
    const [bucket, ...keyParts] = remainder.split("/");
    const key = keyParts.join("/");
    const body = await readBody(req);

    state.objects.set(`${bucket}/${key}`, {
      body: new Uint8Array(body),
      contentType: String(req.headers["content-type"] ?? "application/octet-stream"),
    });

    json(res, 200, { Key: `${bucket}/${key}` });
    return;
  }

  if (req.method === "DELETE" && path.startsWith("/storage/v1/object/")) {
    const bucket = path.slice("/storage/v1/object/".length);
    const body = JSON.parse((await readBody(req)).toString() || "{}") as {
      prefixes?: string[];
    };

    for (const key of body.prefixes ?? []) {
      state.objects.delete(`${bucket}/${key}`);
    }

    json(res, 200, body.prefixes ?? []);
    return;
  }

  if (path === "/rest/v1/storage_objects" && req.method === "POST") {
    if (state.failMetadata) {
      json(res, 500, { message: "metadata failed" });
      return;
    }

    const body = JSON.parse((await readBody(req)).toString() || "{}") as Partial<FakeMetadataRow>;
    const row = addMetadata({
      report_id: body.report_id ?? null,
      item_id: body.item_id ?? null,
      claim_id: body.claim_id ?? null,
      purpose: String(body.purpose),
      provider: body.provider ?? "supabase",
      bucket_name: String(body.bucket_name),
      object_key: String(body.object_key),
      file_size: Number(body.file_size),
      content_type: String(body.content_type),
      checksum: body.checksum ?? null,
    });

    json(res, 201, [row]);
    return;
  }

  if (path === "/rest/v1/storage_objects" && req.method === "GET") {
    const rows = filterRows(state.metadata, url.searchParams);
    const limit = Number(url.searchParams.get("limit") ?? rows.length);
    const offset = Number(url.searchParams.get("offset") ?? 0);
    json(res, 200, rows.slice(offset, offset + limit));
    return;
  }

  if (path === "/rest/v1/storage_objects" && req.method === "DELETE") {
    const id = url.searchParams.get("id");
    if (id?.startsWith("eq.")) {
      const target = id.slice(3);
      state.metadata = state.metadata.filter((row) => row.id !== target);
    }
    res.writeHead(204);
    res.end();
    return;
  }

  if (path === "/rest/v1/profiles" && req.method === "GET") {
    const id = url.searchParams.get("id");
    const userId = id?.startsWith("eq.") ? id.slice(3) : "";
    const role = state.profiles.get(userId);
    json(res, 200, role ? [{ role }] : []);
    return;
  }

  if (path === "/rest/v1/items" && req.method === "GET") {
    const id = url.searchParams.get("id");
    const itemId = id?.startsWith("eq.") ? id.slice(3) : "";
    const item = state.items.get(itemId);
    json(res, 200, item ? [item] : []);
    return;
  }

  json(res, 404, { message: "not found" });
}

let server: Server;
let baseUrl: string;
let service: ReturnType<typeof createStorageService>;

before(async () => {
  server = createServer((req, res) => {
    void handler(req, res).catch((error) => {
      console.error(error);
      json(res, 500, { message: "fake server error" });
    });
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;

  const client = createSupabaseStorageClient({
    url: baseUrl,
    secretKey: SECRET,
  });
  service = createStorageService(client);
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

beforeEach(() => {
  resetState();
});

function pngBytes(size = 128): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  return bytes;
}

function jpegBytes(size = 128): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0], 0);
  return bytes;
}

function pdfBytes(size = 256): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0x25, 0x50, 0x44, 0x46, 0x2d], 0);
  return bytes;
}

function expectStorageError(code: string) {
  return (error: unknown): boolean => {
    assert.ok(error instanceof StorageError, `expected StorageError, got ${String(error)}`);
    assert.equal(error.code, code);
    return true;
  };
}

test("validates the real file type, size and checksum", async () => {
  const png = await validateFile({
    bytes: pngBytes(),
    purpose: "report_photo",
    declaredType: "image/png",
    fileName: "photo.png",
  });

  assert.equal(png.contentType, "image/png");
  assert.equal(png.extension, "png");
  assert.match(png.checksum, /^[a-f0-9]{64}$/);

  await assert.rejects(
    validateFile({
      bytes: pngBytes(),
      purpose: "report_photo",
      declaredType: "image/jpeg",
    }),
    expectStorageError("INVALID_FILE"),
  );

  await assert.rejects(
    validateFile({
      bytes: pdfBytes(),
      purpose: "report_photo",
      declaredType: "application/pdf",
    }),
    expectStorageError("INVALID_FILE"),
  );

  await assert.rejects(
    validateFile({
      bytes: pngBytes(5 * 1024 * 1024 + 1),
      purpose: "report_photo",
      declaredType: "image/png",
    }),
    expectStorageError("INVALID_FILE"),
  );

  const atLimit = await validateFile({
    bytes: pngBytes(5 * 1024 * 1024),
    purpose: "item_photo",
    declaredType: "image/png",
  });
  assert.equal(atLimit.byteLength, 5 * 1024 * 1024);

  await assert.rejects(
    validateFile({
      bytes: new Uint8Array(0),
      purpose: "claim_evidence",
    }),
    expectStorageError("INVALID_FILE"),
  );

  const evidence = await validateFile({
    bytes: pdfBytes(),
    purpose: "claim_evidence",
    declaredType: "application/pdf",
  });
  assert.equal(evidence.contentType, "application/pdf");
  assert.equal(evidence.extension, "pdf");
});

test("uploads a report photo and stores UUID-based metadata", async () => {
  const reportId = "11111111-1111-4111-8111-111111111111";
  const adminId = "22222222-2222-4222-8222-222222222222";
  state.profiles.set(adminId, "admin");

  const upload = await service.uploadReportPhoto({
    reportId,
    bytes: pngBytes(),
    declaredType: "image/png",
    fileName: "../../evil name.png",
  });

  assert.equal(upload.bucketName, STORAGE_BUCKETS.reportImages);
  assert.match(upload.objectKey, /^reports\/[0-9a-f-]{36}\.png$/);
  assert.equal(upload.metadata.report_id, reportId);
  assert.equal(upload.metadata.purpose, "report_photo");
  assert.equal(upload.metadata.bucket_name, "report-images");
  assert.equal(upload.metadata.file_size, 128);
  assert.match(upload.metadata.checksum ?? "", /^[a-f0-9]{64}$/);
  assert.equal(state.metadata.length, 1);

  const signed = await service.createReportPhotoUrl({
    reportId,
    actorId: adminId,
    expiresIn: 300,
  });

  assert.match(signed.url, /\/storage\/v1\/object\/sign\/report-images\/reports\//);
  assert.equal(signed.expiresIn, 300);
  assert.ok(new Date(signed.expiresAt).getTime() > Date.now());

  await assert.rejects(
    service.createReportPhotoUrl({
      reportId,
      actorId: "33333333-3333-4333-8333-333333333333",
    }),
    expectStorageError("UNAUTHORIZED"),
  );
});

test("deletes the uploaded object when metadata insertion fails", async () => {
  state.failMetadata = true;

  await assert.rejects(
    service.uploadReportPhoto({
      reportId: "11111111-1111-4111-8111-111111111111",
      bytes: pngBytes(),
      declaredType: "image/png",
    }),
    expectStorageError("METADATA_FAILED"),
  );

  assert.equal(state.objects.size, 0);
  assert.equal(state.metadata.length, 0);
});

test("does not insert metadata when the storage upload fails", async () => {
  state.failUpload = true;

  await assert.rejects(
    service.uploadReportPhoto({
      reportId: "11111111-1111-4111-8111-111111111111",
      bytes: pngBytes(),
      declaredType: "image/png",
    }),
    expectStorageError("UPLOAD_FAILED"),
  );

  assert.equal(state.objects.size, 0);
  assert.equal(state.metadata.length, 0);
});

test("keeps claim evidence private and requires an admin profile", async () => {
  const claimId = "44444444-4444-4444-8444-444444444444";
  const adminId = "22222222-2222-4222-8222-222222222222";
  const visitorId = "33333333-3333-4333-8333-333333333333";
  state.profiles.set(adminId, "admin");
  state.profiles.set(visitorId, "visitor");

  const upload = await service.uploadClaimEvidence({
    claimId,
    bytes: pdfBytes(),
    declaredType: "application/pdf",
    fileName: "evidence.pdf",
  });

  assert.equal(upload.bucketName, STORAGE_BUCKETS.claimEvidence);
  assert.match(upload.objectKey, /^claims\/[0-9a-f-]{36}\.pdf$/);
  assert.equal(upload.metadata.claim_id, claimId);
  assert.equal(upload.metadata.purpose, "claim_evidence");
  assert.equal(upload.metadata.content_type, "application/pdf");

  await assert.rejects(
    service.createClaimEvidenceUrl({
      claimId,
      actorId: visitorId,
      expiresIn: 60,
    }),
    expectStorageError("UNAUTHORIZED"),
  );

  await assert.rejects(
    service.createClaimEvidenceUrl({ claimId, actorId: null }),
    expectStorageError("UNAUTHORIZED"),
  );

  const signed = await service.createClaimEvidenceUrl({
    claimId,
    actorId: adminId,
    expiresIn: 60,
  });

  assert.match(signed.url, /\/object\/sign\/claim-evidence\/claims\//);
  assert.equal(signed.expiresIn, 60);
});

test("returns public item images only while the item is in a public status", async () => {
  const itemId = "55555555-5555-4555-8555-555555555555";
  const reportId = "11111111-1111-4111-8111-111111111111";
  state.items.set(itemId, {
    status: "available",
    photo_path: null,
    report_id: reportId,
  });

  const upload = await service.uploadItemPhoto({
    itemId,
    bytes: jpegBytes(),
    declaredType: "image/jpeg",
  });
  assert.equal(upload.metadata.item_id, itemId);
  assert.equal(upload.metadata.purpose, "item_photo");

  const image = await service.createItemImageUrl({ itemId });
  assert.ok(image);
  assert.equal(image.visibility, "public");
  assert.equal(image.expiresAt, null);
  assert.equal(image.expiresIn, null);
  assert.match(image.url, /\/storage\/v1\/object\/public\/item-images\/items\//);
  assert.doesNotMatch(image.url, /token=/);

  state.items.set(itemId, {
    status: "picked_up",
    photo_path: null,
    report_id: reportId,
  });
  assert.equal(await service.createItemImageUrl({ itemId }), null);

  state.items.set(itemId, {
    status: "available",
    photo_path: null,
    report_id: reportId,
  });
  state.metadata = state.metadata.filter((row) => row.item_id !== itemId);
  assert.equal(await service.createItemImageUrl({ itemId }), null);

  assert.equal(await service.createItemImageUrl({ itemId: "not-a-real-id" }), null);
});

test("publishes an approved report photo under the deterministic item key", async () => {
  const itemId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const reportId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  const reportUpload = await service.uploadReportPhoto({
    reportId,
    bytes: pngBytes(),
    declaredType: "image/png",
  });

  const published = await service.publishReportPhotoForItem({
    reportPhotoPath: reportUpload.objectKey,
    itemId,
  });

  assert.ok(published);
  assert.equal(published.objectKey, `items/${itemId}.png`);
  assert.ok(state.objects.has(`item-images/items/${itemId}.png`));
  // Publication is a copy: the private original must survive.
  assert.ok(state.objects.has(`report-images/${reportUpload.objectKey}`));

  const metadata = state.metadata.find((row) => row.item_id === itemId);
  assert.ok(metadata);
  assert.equal(metadata.purpose, "item_photo");
  assert.equal(metadata.bucket_name, "item-images");

  const image = await service.resolvePublicItemImage({ itemId });
  assert.ok(image);
  assert.equal(image.visibility, "public");
  assert.match(
    image.url,
    new RegExp(`/object/public/item-images/items/${itemId}\\.png$`),
  );

  // Re-running publication is idempotent and keeps the original report photo.
  const again = await service.publishReportPhotoForItem({
    reportPhotoPath: reportUpload.objectKey,
    itemId,
  });
  assert.ok(again);
  assert.ok(state.objects.has(`report-images/${reportUpload.objectKey}`));
});

test("returns no public image when nothing has been published", async () => {
  const itemId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  assert.equal(await service.resolvePublicItemImage({ itemId }), null);
});

test("falls back to the source report photo for an approved item", async () => {
  const itemId = "77777777-7777-4777-8777-777777777777";
  const reportId = "88888888-8888-4888-8888-888888888888";

  const reportUpload = await service.uploadReportPhoto({
    reportId,
    bytes: pngBytes(),
    declaredType: "image/png",
  });

  // Mirrors approve_report(): items.photo_path is copied from the report.
  state.items.set(itemId, {
    status: "available",
    photo_path: reportUpload.objectKey,
    report_id: reportId,
  });

  const signed = await service.createItemImageUrl({ itemId });
  assert.ok(signed);
  assert.equal(signed.visibility, "signed");
  assert.match(signed.url, /\/object\/sign\/report-images\/reports\//);
});

test("signed fallback URLs expire and are rejected after their lifetime", async () => {
  const itemId = "66666666-6666-4666-8666-666666666666";
  const reportId = "99999999-9999-4999-8999-999999999999";
  state.items.set(itemId, {
    status: "available",
    photo_path: null,
    report_id: reportId,
  });

  await service.uploadReportPhoto({
    reportId,
    bytes: pngBytes(),
    declaredType: "image/png",
  });

  const signed = await service.createItemImageUrl({ itemId, expiresIn: 1 });
  assert.ok(signed);
  assert.equal(signed.visibility, "signed");

  const first = await fetch(signed.url);
  assert.equal(first.status, 200);

  await new Promise((resolve) => setTimeout(resolve, 1100));

  const second = await fetch(signed.url);
  assert.equal(second.status, 403);
});

test("reconcile is dry-run by default and removes only managed orphans when applied", async () => {
  state.objects.set(
    `${STORAGE_BUCKETS.reportImages}/reports/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`,
    {
      body: pngBytes(),
      contentType: "image/png",
    },
  );

  addMetadata({
    report_id: "11111111-1111-4111-8111-111111111111",
    bucket_name: STORAGE_BUCKETS.reportImages,
    object_key: "reports/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png",
    purpose: "report_photo",
  });

  const dryRun = await service.reconcile({
    bucket: STORAGE_BUCKETS.reportImages,
    prefix: "reports/",
  });

  assert.equal(dryRun.apply, false);
  assert.deepEqual(dryRun.orphanObjects, [
    "reports/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png",
  ]);
  assert.equal(dryRun.missingObjects.length, 1);
  assert.equal(state.objects.size, 1);
  assert.equal(state.metadata.length, 1);

  const applied = await service.reconcile({
    bucket: STORAGE_BUCKETS.reportImages,
    prefix: "reports/",
    apply: true,
  });

  assert.deepEqual(applied.deletedOrphanObjects, [
    "reports/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png",
  ]);
  assert.equal(applied.deletedMissingMetadataIds.length, 1);
  assert.equal(state.objects.size, 0);
  assert.equal(state.metadata.length, 0);
});
