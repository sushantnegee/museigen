/**
 * Entity-level aggregation of the grounded per-note verdicts.
 *
 * Each record already has a grounded verdict (confirmed_issue / suspected_issue
 * / rejected_model_claim / no_issue). An entity may have several records, so we
 * roll them up into a single `unresolved_issue` field:
 *
 *   - any record CONFIRMED  -> value:true,  confidence:"confirmed"
 *   - else any SUSPECTED    -> value:true,  confidence:"suspected"
 *   - otherwise             -> value:false, confidence:null
 *
 * "confirmed" means the model claimed an issue and the note supported it.
 * "suspected" means WE found open-issue language the model missed — surfaced
 * for review but marked as lower confidence, so a rejected false positive
 * never becomes an issue while a real miss is not silently dropped.
 */
function aggregateIssue(profile) {
  const contributing = profile.records
    .filter((r) => r.grounding.is_issue)
    .map((r) => ({
      record_id: r.record_id,
      source_id: r.source_id,
      verdict: r.grounding.verdict,
      confidence: r.grounding.confidence,
      grounded_evidence: r.grounding.grounded_evidence,
    }));

  const confirmed = contributing.filter((c) => c.confidence === "confirmed");
  const suspected = contributing.filter((c) => c.confidence === "suspected");

  let value = false;
  let confidence = null;
  if (confirmed.length > 0) {
    value = true;
    confidence = "confirmed";
  } else if (suspected.length > 0) {
    value = true;
    confidence = "suspected";
  }

  return {
    value,
    confidence,
    supporting: contributing,
  };
}

/** Attach `unresolved_issue` to every profile (mutates and returns it). */
function attachIssues(profiles) {
  for (const p of profiles) {
    p.unresolved_issue = aggregateIssue(p);
  }
  return profiles;
}

module.exports = { aggregateIssue, attachIssues };
