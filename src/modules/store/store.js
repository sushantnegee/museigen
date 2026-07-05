const { loadRecords } = require("../reconciliation/loader");
const { MockLlmClient } = require("../reconciliation/llmClient");
const { reconcileEntities } = require("../reconciliation/reconcile");
const { attachIssues } = require("../reconciliation/aggregate");

/**
 * Build the in-memory store once at startup:
 *   load + validate  ->  reconcile per entity  ->  attach grounded issue flag.
 *
 * Quarantined (malformed) records are kept aside and never enter the profiles,
 * so a bad record can be inspected but can never corrupt or crash a read.
 */
function buildStore() {
  const { valid, quarantined } = loadRecords();
  const llm = new MockLlmClient();
  const profiles = attachIssues(reconcileEntities(valid, llm));

  const byId = new Map(profiles.map((p) => [p.id, p]));

  return {
    profiles,
    byId,
    quarantined,
    counts: {
      records_valid: valid.length,
      records_quarantined: quarantined.length,
      entities: profiles.length,
    },
  };
}

// Build the reconciled store once and reuse it across modules.
let instance = null;
function getStore() {
  if (!instance) instance = buildStore();
  return instance;
}

module.exports = { buildStore, getStore };
