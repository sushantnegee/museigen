const express = require("express");
const routes = require("./routes");

const app = express();

// Global middleware.
app.use(express.json());

// Mount all routes under their base paths (/health, /entities, /quarantine).
app.use("/", routes);

// Unknown route -> clean JSON 404 rather than an HTML stack.
app.use((req, res) => {
  res.status(404).json({ error: "not_found", path: req.path });
});

module.exports = app;
