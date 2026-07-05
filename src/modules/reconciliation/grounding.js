/**
 * Grounding layer — the "supervise an unreliable model" core.
 *
 * The mock model produces a raw claim per note: { unresolved_issue, evidence }.
 * The model can be wrong in BOTH directions, so this layer decides whether to
 * trust it by comparing the claim against the actual note text:
 *
 *   - False positive:  model says there is an issue, but the note does not
 *                      support it (evidence absent, or the note says the matter
 *                      is resolved). We REJECT the claim.
 *
 *   - False negative:  model says no issue, but the note independently shows
 *                      open-issue language. We SURFACE it as suspected.
 *
 * The check is deliberately simple, deterministic and explainable (keyword /
 * substring based) rather than another opaque model — so every verdict carries
 * a human-readable reason and can be defended.
 */

// Phrases that indicate a matter is closed / clean.
const RESOLUTION_PATTERNS = [
  /\bno outstanding\b/,
  /\bnothing further\b/,
  /\bno further\b/,
  /\bresolved\b/,
  /\bclosed\b/,
  /\ball clear\b/,
  /\bin order\b/,
  /\boperations normal\b/,
  /\bpassed\b/,
  /\brenewed\b/,
  /\bcompleted\b/,
];

// Phrases that indicate an open / unresolved matter.
const OPEN_PATTERNS = [
  /\boutstanding\b/,
  /\bpending\b/,
  /\bunresolved\b/,
  /\bremains open\b/,
  /\bstill\b/,
  /\bviolation\b/,
  /\bdispute\b/,
  /\bdelay\b/,
];

// Negation fragments to strip before scanning for open signals, so
// "No outstanding actions" does not read as an open issue.
const NEGATION_STRIPS = [
  /\bno outstanding\b/g,
  /\bnothing further\b/g,
  /\bno further\b/g,
  /\bno open\b/g,
];

function normalize(text) {
  return (text || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function hasResolutionSignal(note) {
  return RESOLUTION_PATTERNS.some((re) => re.test(note));
}

function hasOpenSignal(note) {
  let stripped = note;
  for (const re of NEGATION_STRIPS) stripped = stripped.replace(re, " ");
  return OPEN_PATTERNS.some((re) => re.test(stripped));
}

/**
 * Is the model's evidence actually present in / supported by the note?
 * We use a normalized substring match: the evidence must appear in the note.
 */
function evidenceSupported(note, evidence) {
  if (!evidence) return false;
  return normalize(note).includes(normalize(evidence));
}

/**
 * Ground a single note against the model's raw output.
 *
 * @param {string} note
 * @param {{unresolved_issue:boolean, evidence:string|null, missing:boolean}} model
 * @returns {{
 *   verdict: 'confirmed_issue'|'rejected_model_claim'|'suspected_issue'|'no_issue',
 *   is_issue: boolean,
 *   confidence: 'confirmed'|'suspected'|null,
 *   reason: string,
 *   grounded_evidence: string|null
 * }}
 */
function groundNote(note, model) {
  const normNote = normalize(note);
  const resolution = hasResolutionSignal(normNote);
  const open = hasOpenSignal(normNote);

  // No usable model output (e.g. malformed record with no response), or an
  // empty note: nothing to ground a positive claim on. Still run the
  // independent scan in case an open signal exists without a model claim.
  if (model.missing || model.unresolved_issue !== true) {
    if (open && !resolution) {
      return {
        verdict: "suspected_issue",
        is_issue: true,
        confidence: "suspected",
        reason:
          "Model reported no issue, but the note contains open-issue language not reflected by the model.",
        grounded_evidence: note || null,
      };
    }
    return {
      verdict: "no_issue",
      is_issue: false,
      confidence: null,
      reason: model.missing
        ? "No model response for this note; no open-issue language found."
        : "Model reported no issue and the note shows no open-issue language.",
      grounded_evidence: null,
    };
  }

  // From here, the model claims an unresolved issue. Verify it.
  const supported = evidenceSupported(note, model.evidence);

  if (!supported) {
    return {
      verdict: "rejected_model_claim",
      is_issue: false,
      confidence: null,
      reason: `Model claimed an issue, but its evidence ("${model.evidence}") is not supported by the note.`,
      grounded_evidence: null,
    };
  }

  // Evidence is present, but the note may say the matter is resolved.
  if (resolution && !open) {
    return {
      verdict: "rejected_model_claim",
      is_issue: false,
      confidence: null,
      reason:
        "Model claimed an issue and its evidence appears in the note, but the note indicates the matter is resolved/closed.",
      grounded_evidence: null,
    };
  }

  return {
    verdict: "confirmed_issue",
    is_issue: true,
    confidence: "confirmed",
    reason: "Model claimed an issue and the note supports it.",
    grounded_evidence: model.evidence,
  };
}

module.exports = {
  groundNote,
  evidenceSupported,
  hasOpenSignal,
  hasResolutionSignal,
};
