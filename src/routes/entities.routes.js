const { Router } = require("express");
const entitiesController = require("../controllers/entities.controller");

const router = Router();

// GET /entities        (?unresolved=true for the issues-only filter)
router.get("/", entitiesController.listEntities);
// GET /entities/:id
router.get("/:id", entitiesController.getEntityById);

module.exports = router;
