const fs = require("fs");
const path = require("path");

const RESPONSES_PATH = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "data",
  "mock_llm_responses.json"
);

/**
 * Mock LLM client.
 *
 * Exposes a single conceptual method:
 *   extractUnresolvedIssue(recordId, noteText) -> { unresolved_issue, evidence }
 *
 * There is no real model here, so we look up a precomputed response by
 * record_id. The public method still accepts `noteText` (which the mock
 * ignores) so that a real model — one that actually reads the note — can be
 * dropped in behind the exact same interface later, with no change to callers.
 *
 * This layer is intentionally "dumb": it returns the model's raw claim as-is.
 * Deciding whether to TRUST that claim is done separately in grounding.js.
 */
class MockLlmClient {
  constructor(filePath = RESPONSES_PATH) {
    this.responses = {};
    try {
      const raw = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(raw);
      this.responses = (parsed && parsed.responses) || {};
    } catch (err) {
      // If the responses file is missing/unparseable we degrade gracefully:
      // every lookup will simply report as missing rather than crash.
      this.responses = {};
      this.loadError = `could not read/parse ${filePath}: ${err.message}`;
    }
  }

  /**
   * @param {string} recordId  key into the precomputed responses
   * @param {string} noteText   ignored by the mock; used by a real model
   * @returns {{ unresolved_issue: boolean, evidence: string|null, missing: boolean }}
   */
  extractUnresolvedIssue(recordId, noteText) {
    const hit = this.responses[recordId];

    // No precomputed response for this record. Treat as "model said
    // nothing" — not an issue, and flagged missing so downstream code can
    // reason about it explicitly.
    if (!hit || typeof hit !== "object") {
      return { unresolved_issue: false, evidence: null, missing: true };
    }

    return {
      unresolved_issue: hit.unresolved_issue === true,
      evidence: typeof hit.evidence === "string" ? hit.evidence : null,
      missing: false,
    };
  }
}

module.exports = { MockLlmClient };
