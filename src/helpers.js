/** Compact list view of an entity. */
function toListItem(p) {
  return {
    id: p.id,
    name: p.name,
    status: p.status,
    unresolved_issue: p.unresolved_issue.value,
    unresolved_issue_confidence: p.unresolved_issue.confidence,
  };
}

module.exports = { toListItem };
