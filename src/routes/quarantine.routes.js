const { Router } = require("express");
const quarantineController = require("../controllers/quarantine.controller");

const router = Router();

// GET /quarantine
router.get("/", quarantineController.getQuarantine);

module.exports = router;
