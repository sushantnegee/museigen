const healthModule = require("../modules/health/health.module");

// Health / summary counts.
function getHealth(req, res) {
  res.json(healthModule.getHealth());
}

module.exports = { getHealth };
