const quarantineModule = require("../modules/quarantine/quarantine.module");

// Inspect malformed records that were quarantined during ingest, with reasons.
function getQuarantine(req, res) {
  res.json(quarantineModule.getQuarantine());
}

module.exports = { getQuarantine };
