---
name: execution-safety
description: "Audit simulated order lifecycles across instruments for stale signals, quantity increments, exposure limits, duplicate fills and reconciliation."
---

# execution safety

Review existing evidence offline. Name the claim and a possible counterexample first. Never modify source records or call external services.

Use a closed interval starting flat in orders. Supply positive maxAgeMs and maxNotional. Keep event sequence for tied times. Each row requires at, globally unique order reference and kind. Preserve retries. For submit require unique intent, qty, price, received, source live or repair, and explicit booleans ready and halted. Require a live ready unhalted signal with age strictly below maxAgeMs.

Legacy [example.json](example.json) uses barEnd as signal time and positive integer quantities, prices and limit. Version 2 [v2.json](v2.json) uses signalAt, one reporting unit and a decimal limit. Declare instruments by unique symbol, positive quantity step and price tick. Supply symbol on submit. All quantities are positive decimal strings and prices are signed decimals. Check steps from zero. Split runs when instrument terms change.

For model linear (default), require positive multiplier and compare qty times absolute price times multiplier with the order limit. For inverse, nonlinear or converted amounts use model normalized instead, omit multiplier and supply nonnegative decimal exposure on submit. The checker trusts externally computed exposure and counts those orders separately. Verify its basis independently.

A fill has globally unique fillId and incremental qty. Optional fill price is an individual execution price checked against tick. Any event symbol must agree with its order. Optional instrument and event unit must match the reporting unit. A cancel or reject means confirmed terminal status. Reconcile open orders against a separate simulator ledger. Verify cross-leg dependencies, positions, margin, exercise, fees and restart behavior separately. Never connect to a broker, send orders, cancel or retry orders, or authorize trading.

## Run

From this directory run `node scripts/check.mjs input.json` (Node 22+). Use one UTF-8 JSON object with unique keys and a rows array. Omitted version means legacy. Set numeric version 2 for extended inputs. Times are nonnegative integer epoch milliseconds. JSON numbers must be safe integers without exponents. Decimal fields use quoted plain base-ten strings with up to 36 whole and 18 fractional digits. Reject excess precision before conversion.

Keep vendor mappings separate. Reconcile source counts and record conversions. Never invent missing fields. Exit 0 means listed checks passed, 2 means findings, 1 means invalid input. Report counts, first affected row (one-based where available), scope and unknowns. Use only synthetic cases for public regressions. No result authorizes deployment.
