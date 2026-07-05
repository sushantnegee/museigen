const { getStore } = require("../store/store");

/** Malformed records that were quarantined during ingest, with reasons. */
function getQuarantine() {
  const store = getStore();
  return {
    count: store.quarantined.length,
    quarantined: store.quarantined,
  };
}

module.exports = { getQuarantine };
