const { getStore } = require("../store/store");

/** Health / summary counts. */
function getHealth() {
  return { status: "ok", ...getStore().counts };
}

module.exports = { getHealth };
