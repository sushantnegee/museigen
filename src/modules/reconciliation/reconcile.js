const { groundNote } = require("./grounding");

/**
 * Reconciliation — turn many messy records into one profile per entity.
 *
 * Decisions encoded here:
 *  - Dedup: records identical on (entity, source, time, status, note) are
 *    collapsed to one; the duplicate record_ids are kept for provenance.
 *  - Field reconciliation (status, name): AUTHORITY FIRST (lowest source_tier
 *    wins), then RECENCY (latest observed_at) as the tie-break.
 *  - Same-entity detection: we do NOT auto-merge distinct entity_ids. Instead
 *    we flag `possible_duplicate_of` when normalized names match, so no data
 *    is lost and no false merge is silently committed.
 *  - Provenance: every reconciled value records which record/source it came
 *    from, plus the alternatives that lost.
 */

// Legal-suffix / noise tokens stripped when comparing entity names.
const NAME_NOISE = new Set([
  "pvt",
  "private",
  "ltd",
  "limited",
  "inc",
  "llc",
  "corp",
  "co",
  "company",
]);

function normalizeName(name) {
  return (name || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok && !NAME_NOISE.has(tok))
    .join(" ")
    .trim();
}

/**
 * Authority-first, recency-second comparator.
 * Lower source_tier is more authoritative and sorts first; for equal tiers,
 * the more recent observed_at sorts first.
 */
function byAuthorityThenRecency(a, b) {
  if (a.source_tier !== b.source_tier) return a.source_tier - b.source_tier;
  return new Date(b.observed_at) - new Date(a.observed_at);
}

/** Collapse records that are identical on the fields that define a repeat. */
function dedupe(records) {
  const seen = new Map();
  for (const r of records) {
    const key = [
      r.entity_id,
      r.source_id,
      r.observed_at,
      r.status,
      (r.note || "").trim().toLowerCase(),
    ].join("|");
    if (seen.has(key)) {
      seen.get(key).duplicate_record_ids.push(r.record_id);
    } else {
      seen.set(key, { ...r, duplicate_record_ids: [] });
    }
  }
  return [...seen.values()];
}

/** Pick a reconciled value for a field, with provenance and alternatives. */
function reconcileField(records, field) {
  const ordered = [...records].sort(byAuthorityThenRecency);
  const winner = ordered[0];
  const provOf = (r) => ({
    value: r[field],
    record_id: r.record_id,
    source_id: r.source_id,
    source_tier: r.source_tier,
    observed_at: r.observed_at,
  });
  return {
    value: winner[field],
    from: provOf(winner),
    // Distinct competing values that lost, in authority order.
    alternatives: ordered
      .slice(1)
      .filter((r) => r[field] !== winner[field])
      .map(provOf),
  };
}

/** Flag pairs of entities whose normalized names match. */
function detectPossibleDuplicates(profiles) {
  const byNorm = new Map();
  for (const p of profiles) {
    const norm = normalizeName(p.name);
    if (!norm) continue;
    if (!byNorm.has(norm)) byNorm.set(norm, []);
    byNorm.get(norm).push(p);
  }
  for (const group of byNorm.values()) {
    if (group.length < 2) continue;
    for (const p of group) {
      p.possible_duplicate_of = group
        .filter((o) => o.id !== p.id)
        .map((o) => ({
          entity_id: o.id,
          name: o.name,
          reason: "normalized entity name matches",
        }));
    }
  }
}

/**
 * Build one profile per entity from the validated records.
 * The entity-level unresolved_issue flag is added separately (see aggregate.js).
 */
function reconcileEntities(validRecords, llm) {
  // Group by entity_id.
  const groups = new Map();
  for (const r of validRecords) {
    if (!groups.has(r.entity_id)) groups.set(r.entity_id, []);
    groups.get(r.entity_id).push(r);
  }

  const profiles = [];

  for (const [entityId, rawGroup] of groups) {
    const records = dedupe(rawGroup);

    const statusField = reconcileField(records, "status");
    const nameField = reconcileField(records, "entity_name");

    // Attach model output + grounded verdict to each record.
    const enrichedRecords = records.map((r) => {
      const model = llm.extractUnresolvedIssue(r.record_id, r.note);
      const grounding = groundNote(r.note, model);
      return {
        record_id: r.record_id,
        source_id: r.source_id,
        source_tier: r.source_tier,
        observed_at: r.observed_at,
        status: r.status,
        note: r.note,
        duplicate_record_ids: r.duplicate_record_ids,
        model,
        grounding,
      };
    });

    profiles.push({
      id: entityId,
      name: nameField.value,
      status: statusField.value,
      possible_duplicate_of: [],
      provenance: {
        name: nameField,
        status: statusField,
      },
      records: enrichedRecords,
    });
  }

  detectPossibleDuplicates(profiles);

  return profiles;
}

module.exports = {
  reconcileEntities,
  normalizeName,
  byAuthorityThenRecency,
  dedupe,
  reconcileField,
};
