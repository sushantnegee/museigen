const app = require("./app");
const { getStore } = require("./modules/store/store");

const PORT = process.env.PORT || 3000;

if (require.main === module) {
  // Build the reconciled store once at startup. If ingest itself fails, we
  // still boot and surface the problem rather than crashing the process.
  const store = getStore();
  app.listen(PORT, () => {
    console.log(`Museigen reconciler listening on http://localhost:${PORT}`);
    console.log(
      `  ${store.counts.entities} entities, ` +
        `${store.counts.records_valid} valid records, ` +
        `${store.counts.records_quarantined} quarantined`
    );
  });
}

module.exports = app;
