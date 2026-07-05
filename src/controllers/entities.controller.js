const entitiesModule = require("../modules/entities/entities.module");

// List reconciled entities. `?unresolved=true` returns only those with an
// unresolved issue.
function listEntities(req, res) {
  const onlyUnresolved = String(req.query.unresolved).toLowerCase() === "true";
  res.json(entitiesModule.listEntities({ onlyUnresolved }));
}

// Full reconciled profile for one entity, including provenance and the
// grounded per-record verdicts.
function getEntityById(req, res) {
  const profile = entitiesModule.getEntityById(req.params.id);
  if (!profile) {
    return res
      .status(404)
      .json({ error: "entity_not_found", id: req.params.id });
  }
  res.json(profile);
}

module.exports = { listEntities, getEntityById };
