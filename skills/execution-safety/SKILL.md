---
name: execution-safety
description: "Audit recorded simulated order events for stale or repaired signals, kill-switch violations, duplicated submission, overfills and unresolved orders."
---

# execution safety

Review existing evidence offline. Do not modify source data or call external services.
First name the claim and the observation that would refute it.

Use a closed simulation interval starting with no open orders. Require independently set positive maxAgeMs and per-order maxNotional. Keep provider sequence for tied timestamps. Supply at, order and kind on each event. Do not silently discard retries.

For submit require unique intent, qty, fixed-unit price, original barEnd, received, source live or repair, and explicit booleans ready and halted at submission. Only live ready unhalted submissions qualify. Age from barEnd must be strictly below maxAgeMs. Use positive integer quantities and prices. A fill supplies unique fillId and incremental qty. A cancel or reject means confirmed terminal status, never a request. Split multi-leg intents before using this single-order model only when independently justified.

Investigate unresolved orders against an independent simulator ledger. Separately check position limits, partial-fill accounting, risk reservations, halt propagation and restart reconciliation. Treat missing evidence as unknown. Never connect to a broker, send, cancel or retry orders, or authorize trading.

## Run

From this skill directory use `node scripts/check.mjs input.json` (Node 22+).
See [example.json](example.json) for a synthetic input. Use a single UTF-8 JSON object with unique keys, rows in an array and nonnegative integer epoch milliseconds. All numbers must be safe integers. If conversion is needed, document the mapping and reconcile input and output counts. Never invent missing fields or thresholds.

Exit 0 means the listed checks passed, 2 means findings, 1 means invalid input. Report scope, counts, first affected row (one-based where available), unknowns and a minimal synthetic regression for a verified defect. Keep raw trading records private. Never treat a clean result as deployment approval.
