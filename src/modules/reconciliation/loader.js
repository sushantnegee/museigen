const fs = require("fs");
const path = require("path");

const RECORDS_PATH = path.join(__dirname, "..", "..", "..", "data", "records.json");

const VALID_STATUSES = ["active", "dormant", "flagged", "unknown"];

// IDs may only contain letters, digits and hyphens. Any other special
// character (e.g. a "?") means a malformed id.
const ID_CHARSET = /^[A-Za-z0-9-]+$/;
// source_id must follow the S-<letters/digits>-<number> shape, e.g. S-OFF-1,
// S-NEWS-7, S-VER-3. Anything else (wrong prefix, missing parts, "S-???") is
// quarantined rather than trusted for provenance.
const SOURCE_ID_FORMAT = /^S-[A-Za-z0-9]+-\d+$/;

/**
 * Validate and normalize a single raw record.
 *
 * Returns either:
 *   { ok: true,  record: <cleaned record> }
 *   { ok: false, record: <raw record>, reasons: [ ...why it failed ] }
 *
 * We are deliberately strict about the fields we later rely on for
 * reconciliation (entity_id, source_tier, observed_at) and lenient about
 * the rest. A record that fails any hard check is quarantined, never dropped
 * silently and never allowed to crash the pipeline.
 */
function validateRecord(raw) {
  const reasons = [];

  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, record: raw, reasons: ["record is not an object"] };
  }

  // record_id — we need something to key the LLM response and provenance on.
  const recordId =
    typeof raw.record_id === "string" && raw.record_id.trim() !== ""
      ? raw.record_id.trim()
      : null;
  if (!recordId) reasons.push("record_id missing or empty");
  else if (!ID_CHARSET.test(recordId)) {
    reasons.push("record_id contains invalid characters (letters, digits and - only)");
  }

  // entity_id — without this we cannot attach the record to any entity.
  const entityId =
    typeof raw.entity_id === "string" && raw.entity_id.trim() !== ""
      ? raw.entity_id.trim()
      : null;
  if (!entityId) reasons.push("entity_id missing or null");
  else if (!ID_CHARSET.test(entityId)) {
    reasons.push("entity_id contains invalid characters (letters, digits and - only)");
  }

  // entity_name — soft: empty is tolerated, we just note it.
  const entityName =
    typeof raw.entity_name === "string" ? raw.entity_name.trim() : "";

  // source_id — required and must match the S-XXX-N format. This is the
  // provenance handle for every reconciled value, so a malformed one
  // (e.g. "S-???") is quarantined rather than silently kept.
  const sourceId =
    typeof raw.source_id === "string" && raw.source_id.trim() !== ""
      ? raw.source_id.trim()
      : null;
  if (!sourceId) reasons.push("source_id missing or empty");
  else if (!SOURCE_ID_FORMAT.test(sourceId)) {
    reasons.push("source_id not in expected format S-XXX-N (letters, digits and - only)");
  }

  // source_tier — must be an integer 1..3 (1 most authoritative). A
  // non-integer like the string "two" is rejected rather than guessed.
  let sourceTier = null;
  if (typeof raw.source_tier === "number" && Number.isInteger(raw.source_tier)) {
    sourceTier = raw.source_tier;
  }
  if (sourceTier === null || sourceTier < 1 || sourceTier > 3) {
    reasons.push("source_tier not an integer in 1..3");
  }

  // observed_at — must parse to a real date, used for recency tie-breaks.
  let observedAt = null;
  if (typeof raw.observed_at === "string") {
    const parsed = new Date(raw.observed_at);
    if (!Number.isNaN(parsed.getTime())) {
      observedAt = parsed.toISOString();
    }
  }
  if (observedAt === null) reasons.push("observed_at not a valid date");

  // status — normalize (trim + lowercase) then check the allowed set.
  // "ACTIVE " -> "active" is fine; anything outside the set is rejected.
  let status = null;
  if (typeof raw.status === "string") {
    const normalized = raw.status.trim().toLowerCase();
    if (VALID_STATUSES.includes(normalized)) status = normalized;
  }
  if (status === null) reasons.push("status not one of active/dormant/flagged/unknown");

  // note — free text; null is tolerated and treated as empty (no note).
  const note = typeof raw.note === "string" ? raw.note : "";

  if (reasons.length > 0) {
    return { ok: false, record: raw, reasons };
  }

  return {
    ok: true,
    record: {
      record_id: recordId,
      entity_id: entityId,
      entity_name: entityName,
      source_id: sourceId,
      source_tier: sourceTier,
      observed_at: observedAt,
      status,
      note,
    },
  };
}

/**
 * Load records.json from disk, validate every record, and split into
 * valid vs quarantined buckets. A malformed file or malformed record
 * is handled explicitly and never throws to the caller.
 */
function loadRecords(filePath = RECORDS_PATH) {
  let parsed;
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    parsed = JSON.parse(raw);
  } catch (err) {
    // Unreadable / unparseable file: return empty buckets rather than crash.
    return {
      valid: [],
      quarantined: [],
      error: `could not read/parse ${filePath}: ${err.message}`,
    };
  }

  const rawRecords = Array.isArray(parsed && parsed.records)
    ? parsed.records
    : [];

  const valid = [];
  const quarantined = [];

  for (const raw of rawRecords) {
    const result = validateRecord(raw);
    if (result.ok) {
      valid.push(result.record);
    } else {
      quarantined.push({
        record_id:
          raw && typeof raw.record_id === "string" ? raw.record_id : null,
        raw,
        reasons: result.reasons,
      });
    }
  }

  return { valid, quarantined };
}

module.exports = { loadRecords, validateRecord, VALID_STATUSES };
