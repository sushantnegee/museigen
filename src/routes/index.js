const { Router } = require("express");
const healthRoutes = require("./health.routes");
const entitiesRoutes = require("./entities.routes");
const quarantineRoutes = require("./quarantine.routes");

const router = Router();

// Mount each feature router under its base path.
router.use("/health", healthRoutes);
router.use("/entities", entitiesRoutes);
router.use("/quarantine", quarantineRoutes);

module.exports = router;
