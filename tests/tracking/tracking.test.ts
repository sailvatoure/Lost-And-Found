import assert from "node:assert/strict";
import test from "node:test";

import {
  isTrackingCode,
  mapTrackedApplication,
  queryTrackedApplication,
  TrackingQueryError,
  trackingStatusMessage,
} from "../../src/lib/tracking";
import {
  contactsMatch,
  normalizeContact,
  normalizePhone,
  normalizeTrackingCode,
} from "../../src/lib/validation";

test("normalises tracking codes before lookup", () => {
  assert.equal(normalizeTrackingCode("  rpt-2026-0001 "), "RPT-2026-0001");
  assert.equal(normalizeTrackingCode("clm-2026-0012"), "CLM-2026-0012");
  assert.equal(isTrackingCode("RPT-2026-0001"), true);
  assert.equal(isTrackingCode("CLM-2026-0001"), true);
  assert.equal(isTrackingCode("LF-2026-0001"), false);
  assert.equal(isTrackingCode("RPT-26-1"), false);
});

test("normalises emails to lowercase and trims phones", () => {
  assert.equal(
    normalizeContact("  Ajeng.Tyas@Mail.UGM.ac.id  "),
    "ajeng.tyas@mail.ugm.ac.id",
  );
  assert.equal(normalizeContact("  0812-3456-7890  "), "0812-3456-7890");
});

test("canonicalises Indonesian phone prefixes", () => {
  assert.equal(normalizePhone("0812-3456-7890"), "081234567890");
  assert.equal(normalizePhone("+62 812 3456 7890"), "081234567890");
  assert.equal(normalizePhone("62 812 3456 7890"), "081234567890");
  assert.equal(normalizePhone("81234567890"), "081234567890");
  assert.equal(normalizePhone("0274-513163"), "0274513163");
  assert.equal(normalizePhone("+62 274 513163"), "0274513163");
  assert.equal(normalizePhone(""), "");
});

test("matches stored contacts without leaking the format", () => {
  // Email comparison is case-insensitive.
  assert.equal(
    contactsMatch("Ajeng@Mail.UGM.ac.id", "ajeng@mail.ugm.ac.id"),
    true,
  );
  // Phone comparison ignores spaces, dashes, parentheses, and +62/62.
  assert.equal(contactsMatch("0812-3456-7890", "+62 812 3456 7890"), true);
  assert.equal(contactsMatch("0812-3456-7890", "6281234567890"), true);
  assert.equal(contactsMatch("0812-3456-7890", "081234567890"), true);
  assert.equal(contactsMatch("0812-3456-7890", "(0812) 3456-7890"), true);
  assert.equal(contactsMatch("0274-513163", "+62 274 513163"), true);
  // An email must never be matched by its digits.
  assert.equal(contactsMatch("user123@example.com", "123"), false);
  assert.equal(contactsMatch("081234567890@example.com", "081234567890"), false);
  assert.equal(contactsMatch("", "081234567890"), false);
});

test("maps a tracked report row", () => {
  const result = mapTrackedApplication({
    tracking_code: "RPT-2026-0003",
    kind: "report",
    status: "approved",
    item_name: "Dompet kulit",
    item_code: "LF-2026-0003",
    submitted_at: "2026-11-20T03:04:05.000Z",
    can_collect: false,
    review_note: "  Barang sudah diverifikasi.  ",
    item_status: "available",
  });

  assert.ok(result);
  assert.equal(result.kind, "report");
  assert.equal(result.status, "approved");
  assert.equal(result.itemName, "Dompet kulit");
  assert.equal(result.itemCode, "LF-2026-0003");
  assert.equal(result.canCollect, false);
  assert.equal(result.reviewNote, "Barang sudah diverifikasi.");
  assert.equal(result.itemStatus, "available");
  assert.match(result.statusMessage, /katalog publik/);
});

test("maps an approved claim that is ready for pickup", () => {
  const result = mapTrackedApplication({
    tracking_code: "CLM-2026-0002",
    kind: "claim",
    status: "approved",
    item_name: "Dompet kulit",
    item_code: "LF-2026-0002",
    submitted_at: "2026-11-21T03:04:05.000Z",
    can_collect: true,
    review_note: "Bawa identitas asli.",
    item_status: "ready_for_pickup",
  });

  assert.ok(result);
  assert.equal(result.kind, "claim");
  assert.equal(result.canCollect, true);
  assert.equal(result.itemStatus, "ready_for_pickup");
  assert.equal(result.reviewNote, "Bawa identitas asli.");
  assert.match(result.statusMessage, /dapat diambil/);
});

test("reports a collected claim without inviting another pickup", () => {
  const result = mapTrackedApplication({
    tracking_code: "CLM-2026-0002",
    kind: "claim",
    status: "approved",
    item_name: "Dompet kulit",
    item_code: "LF-2026-0002",
    submitted_at: "2026-11-21T03:04:05.000Z",
    can_collect: false,
    review_note: "Sudah diserahkan.",
    item_status: "picked_up",
  });

  assert.ok(result);
  assert.equal(result.canCollect, false);
  assert.equal(result.itemStatus, "picked_up");
  assert.match(result.statusMessage, /sudah diserahkan/);
});

test("hides an in-progress review note", () => {
  const result = mapTrackedApplication({
    tracking_code: "RPT-2026-0001",
    kind: "report",
    status: "pending",
    item_name: "Tas",
    item_code: null,
    submitted_at: "2026-11-20T03:04:05.000Z",
    can_collect: false,
    review_note: "Catatan sementara petugas.",
    item_status: null,
  });

  assert.ok(result);
  assert.equal(result.reviewNote, null);
  assert.equal(result.itemStatus, null);
});

test("rejects malformed or mismatched tracking rows", () => {
  assert.equal(mapTrackedApplication(null), null);
  assert.equal(mapTrackedApplication(undefined), null);
  assert.equal(
    mapTrackedApplication({
      tracking_code: "RPT-2026-0001",
      kind: "report",
      status: "approved",
      item_name: "",
      submitted_at: "2026-11-20T03:04:05.000Z",
    }),
    null,
  );
  // An unknown kind is never rendered.
  assert.equal(
    mapTrackedApplication({
      tracking_code: "RPT-2026-0001",
      kind: "item",
      status: "pending",
      item_name: "Tas",
      submitted_at: "2026-11-20T03:04:05.000Z",
    }),
    null,
  );
  assert.equal(
    mapTrackedApplication({
      tracking_code: "RPT-2026-0001",
      kind: "report",
      status: "collected",
      item_name: "Tas",
      submitted_at: "2026-11-20T03:04:05.000Z",
    }),
    null,
  );
});

test("queries a report with normalised code and contact", async () => {
  const calls: Array<{ p_code: string; p_contact: string }> = [];

  const result = await queryTrackedApplication(
    async (args) => {
      calls.push(args);
      return {
        data: [
          {
            tracking_code: "RPT-2026-0003",
            kind: "report",
            status: "approved",
            item_name: "Dompet kulit",
            item_code: "LF-2026-0003",
            submitted_at: "2026-11-20T03:04:05.000Z",
            can_collect: false,
            review_note: "Barang sudah diverifikasi.",
            item_status: "available",
          },
        ],
        error: null,
      };
    },
    { code: "  rpt-2026-0003 ", contact: "  Ajeng@Mail.UGM.ac.id " },
  );

  assert.deepEqual(calls, [
    { p_code: "RPT-2026-0003", p_contact: "ajeng@mail.ugm.ac.id" },
  ]);
  assert.ok(result);
  assert.equal(result.kind, "report");
  assert.equal(result.itemCode, "LF-2026-0003");
});

test("queries a claim with the email used at submission", async () => {
  const calls: Array<{ p_code: string; p_contact: string }> = [];

  const result = await queryTrackedApplication(
    async (args) => {
      calls.push(args);
      return {
        data: [
          {
            tracking_code: "CLM-2026-0002",
            kind: "claim",
            status: "approved",
            item_name: "Dompet kulit",
            item_code: "LF-2026-0002",
            submitted_at: "2026-11-21T03:04:05.000Z",
            can_collect: true,
            review_note: "Bawa identitas asli.",
            item_status: "ready_for_pickup",
          },
        ],
        error: null,
      };
    },
    { code: "clm-2026-0002", contact: "  Ajeng@Mail.UGM.ac.id " },
  );

  assert.deepEqual(calls, [
    { p_code: "CLM-2026-0002", p_contact: "ajeng@mail.ugm.ac.id" },
  ]);
  assert.ok(result);
  assert.equal(result.kind, "claim");
  assert.equal(result.canCollect, true);
  assert.equal(result.itemStatus, "ready_for_pickup");
});

test("does not call the RPC for a malformed code", async () => {
  let called = false;

  const result = await queryTrackedApplication(
    async () => {
      called = true;
      return { data: null, error: null };
    },
    { code: "LF-2026-0001", contact: "ajeng@mail.ugm.ac.id" },
  );

  assert.equal(result, null);
  assert.equal(called, false);
});

test("surfaces a missing tracking RPC as a typed error", async () => {
  await assert.rejects(
    () =>
      queryTrackedApplication(
        async () => ({ data: null, error: { code: "PGRST202" } }),
        { code: "RPT-2026-0001", contact: "ajeng@mail.ugm.ac.id" },
      ),
    (error: unknown) =>
      error instanceof TrackingQueryError && error.code === "PGRST202",
  );
});

test("status copy distinguishes report and claim outcomes", () => {
  assert.match(trackingStatusMessage("report", "pending"), /menunggu verifikasi/);
  assert.match(trackingStatusMessage("report", "rejected"), /belum dapat/);
  assert.match(
    trackingStatusMessage("report", "approved", "available"),
    /katalog publik/,
  );
  assert.match(
    trackingStatusMessage("report", "approved", "picked_up"),
    /sudah diserahkan/,
  );
  assert.match(
    trackingStatusMessage("report", "approved", "archived"),
    /diarsipkan/,
  );
  assert.match(trackingStatusMessage("claim", "pending"), /sedang ditinjau/);
  assert.match(trackingStatusMessage("claim", "rejected"), /bukti tambahan/);
  assert.match(
    trackingStatusMessage("claim", "approved", "available"),
    /sedang menyiapkan/,
  );
  assert.match(
    trackingStatusMessage("claim", "approved", "archived"),
    /diarsipkan/,
  );
});
