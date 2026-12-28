---
name: market-data-integrity
description: "Audit completed one-minute candle coverage, late receipts, revisions, duplicates and historical repairs in captured market data."
---

# market data integrity

Review existing evidence offline. Do not modify source data or call external services.
First name the claim and the observation that would refute it.

Confirm the expected active one-minute grid independently of the observations. Use one contiguous session segment per input. Split at breaks and changes in the symbol universe. Never shrink the grid to match arrivals. If the exchange calendar or instrument eligibility is unknown, report that limitation.

Use [startMs,endMs) aligned to minutes, distinct case-sensitive symbols, and positive maxLagMs. In receipt order supply symbol, minute start (start), local receipt time (received), positive integer close in a consistent fixed unit, and source live or repair. Preserve repeated observations. Only classify original real-time receipts as live. Flag delayed vendor status separately. Never use archive timestamps as proof of timeliness.

The first nonpremature observation owns each symbol-minute. Lag must be strictly below maxLagMs. Repeats compare closes against that first value. A later correction cannot restore live coverage. Report expected = live + repaired + late + missing, plus duplicates and revisions. Inspect changed OHLC and volume separately. Cross-check a second feed by symbol and minute before claiming price agreement.

## Run

From this skill directory use `node scripts/check.mjs input.json` (Node 22+).
See [example.json](example.json) for a synthetic input. Use a single UTF-8 JSON object with unique keys, rows in an array and nonnegative integer epoch milliseconds. All numbers must be safe integers. If conversion is needed, document the mapping and reconcile input and output counts. Never invent missing fields or thresholds.

Exit 0 means the listed checks passed, 2 means findings, 1 means invalid input. Report scope, counts, first affected row (one-based where available), unknowns and a minimal synthetic regression for a verified defect. Keep raw trading records private. Never treat a clean result as deployment approval.
