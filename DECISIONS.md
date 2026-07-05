# Decisions

Short log of the main design calls and the reasoning behind them.

## Architecture

A single startup pipeline builds an in-memory store, served by Express:
`load + validate → reconcile per entity → ground the model output → aggregate`.
Each stage is its own module with one job, so the messy parts (validation,
grounding, reconciliation) are isolated and independently testable. The HTTP
layer is split into routes → controllers → modules so request handling stays
thin and the business logic is reusable.

## Main calls

**Field reconciliation — authority first, then recency.** When records disagree
on `status` (or `name`), the lowest `source_tier` wins; ties break on the latest
`observed_at`. Rationale: a tier-1 official source should outweigh a later tier-3
news rumour. The losing values are kept in `provenance.status.alternatives`, and
a losing record's *confirmed issue* still surfaces via the separate
`unresolved_issue` field — status and issue are tracked independently.

**Grounding — supervise the model in both directions.** The model is treated as
useful but unreliable. For each note:
- *Model claims an issue* → accept only if its `evidence` actually appears in the
  note **and** the note is not phrased as resolved/closed. This rejects false
  positives (e.g. a claim on a note that says concerns were "resolved and
  closed", or evidence text that does not appear in the note at all).
- *Model claims no issue* → independently scan the note for open-issue language.
  This catches false negatives (e.g. a note describing an "outstanding … still
  pending" matter that the model marked `false`).

Confirmed vs suspected confidence keeps the two apart: a rejected false positive
never becomes an issue, while a real miss is surfaced (not silently dropped) at
lower confidence. The check is deliberately simple and deterministic
(substring + keyword lists with negation stripping so "No outstanding actions"
does not read as open) rather than a second opaque model, so every verdict has a
defensible, human-readable reason.

**Same-entity detection — flag, don't merge.** Two entities like "Vega
Components" and "Vega Components Pvt Ltd" are almost certainly one company, but
auto-merging on name similarity risks silently fusing two distinct legal
entities. They are kept separate with a `possible_duplicate_of` link (match after
stripping legal suffixes like *Pvt/Ltd*). Nothing is lost, no false merge is
committed, and a human can decide — the safer, reversible call.

**Dedup.** Records identical on (entity, source, time, status, note) are
collapsed to one; the duplicate `record_id`s are retained under
`duplicate_record_ids`. This removes exact repeats without discarding the fact
that the same observation was recorded more than once.

**Malformed records — quarantine, never crash.** Validation is strict on the
fields reconciliation depends on (`entity_id`, correctly-formatted `source_id`,
integer `source_tier` 1–3, parseable `observed_at`) and lenient elsewhere
(`note: null` → `""`). A record that fails any hard check is quarantined with its
reasons, viewable at `GET /quarantine`; it never enters a profile. A missing LLM
response degrades to "model said nothing", not an error.

## Assumptions

- Aggregation: an entity has an unresolved issue if **any** record grounds to
  one. Confirmed outranks suspected for the entity-level confidence.
- Persistence: in-memory only, rebuilt from the JSON at startup. For this data
  size and a read-only API that is sufficient; no database was warranted.
- A non-integer `source_tier` (e.g. the string `"two"`) is treated as malformed
  rather than coerced — guessing the intent of a bad value is worse than
  rejecting it. The same applies to an `id` containing unexpected characters.
- Reconciliation of `note`/issue is done per record then aggregated; note *text*
  itself is not reconciled across records.

## Known limitations

- The grounding keyword lists are tuned to the current phrasing; they would need
  broadening (or a real model behind the same `extractUnresolvedIssue` interface)
  for arbitrary notes. Negation handling is minimal.
- No automated test suite yet — unit tests per module (loader edge cases,
  grounding truth table, reconciliation tie-breaks) would be the next addition.
- `possible_duplicate_of` uses exact normalized-name equality; real dedup would
  want fuzzy matching and a confidence score.
- No pagination/auth/rate-limiting.
