# Museigen Reconciler

A small backend service that reconciles messy, sometimes conflicting records
into **one profile per entity**, and derives a single model-assisted field —
`unresolved_issue` — that is kept **grounded to the source note** rather than
blindly trusting the model.

## Requirements

- Node.js 18+ (no other services; data is read from local JSON files)

## Run

```bash
npm install
npm start
# -> Museigen reconciler listening on http://localhost:3000
```

Set a different port with `PORT=4000 npm start`.

The pipeline runs once at startup: **load + validate → reconcile per entity →
attach grounded issue flag**, and the result is served from memory.

## API

| Method / path | Description |
|---|---|
| `GET /entities` | List of reconciled entities: `id`, `name`, `status`, `unresolved_issue` (+ confidence). |
| `GET /entities?unresolved=true` | Only entities that have an unresolved issue. |
| `GET /entities/:id` | Full reconciled profile: reconciled values **with provenance**, every record with its model output and grounded verdict, `possible_duplicate_of`, and the `unresolved_issue` block. `404` if unknown. |
| `GET /quarantine` | Malformed records rejected during ingest, each with the reasons it failed. |
| `GET /health` | Status + counts (valid records, quarantined, entities). |

### Examples

```bash
curl http://localhost:3000/entities
curl "http://localhost:3000/entities?unresolved=true"
curl http://localhost:3000/entities/E1
curl http://localhost:3000/quarantine
```

## What the output means

- **`status`** is reconciled across all of an entity's records (authority first,
  then recency). `provenance.status` shows which record won and which lost.
- **`unresolved_issue.value`** is `true` if any record grounds to a real issue.
  - `confidence: "confirmed"` — the model claimed an issue and the note supports it.
  - `confidence: "suspected"` — the model said *no* issue, but the note contains
    open-issue language the model missed (surfaced for review).
  - A model claim that the note does **not** support is rejected and never
    becomes an issue.
- **`possible_duplicate_of`** links entities whose names match after normalizing
  (e.g. `E2` "Vega Components" ↔ `E2b` "Vega Components Pvt Ltd"). They are
  **not** auto-merged.

## Layout

Layered request flow: **server → app → routes → controllers → modules**.

```
data/                       records.json + mock_llm_responses.json
src/
  server.js                 starts the server
  app.js                    Express app, middleware, mounts routes, 404 handler
  helpers.js                shared pure helpers (e.g. entity list view)
  routes/                   URL -> controller
    index.js                mounts /health, /entities, /quarantine
    health.routes.js
    entities.routes.js
    quarantine.routes.js
  controllers/              HTTP in/out: parse request, call module, respond
    health.controller.js
    entities.controller.js
    quarantine.controller.js
  modules/                  business logic + storage (the "service" layer)
    store/store.js          build the in-memory store once at startup
    health/health.module.js
    entities/entities.module.js
    quarantine/quarantine.module.js
    reconciliation/
      loader.js             validate + normalize records; quarantine malformed ones
      llmClient.js          mock model behind extractUnresolvedIssue(recordId, note)
      grounding.js          verify each model claim against the note (both directions)
      reconcile.js          group, dedup, reconcile fields, detect possible duplicates
      aggregate.js          roll per-note verdicts into one entity-level issue flag
```
