const { getStore } = require("../store/store");
const { toListItem } = require("../../helpers");

/**
 * List reconciled entities. `onlyUnresolved` returns only those with an
 * unresolved issue.
 */
function listEntities({ onlyUnresolved = false } = {}) {
  let items = getStore().profiles;
  if (onlyUnresolved) {
    items = items.filter((p) => p.unresolved_issue.value);
  }
  return {
    count: items.length,
    entities: items.map(toListItem),
  };
}

/** Full reconciled profile for one entity, or null if unknown. */
function getEntityById(id) {
  return getStore().byId.get(id) || null;
}

module.exports = { listEntities, getEntityById };
