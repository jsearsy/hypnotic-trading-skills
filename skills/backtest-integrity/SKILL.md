---
name: backtest-integrity
description: "Review closed trades and marked positions for point-in-time leakage, walk-forward overlap, execution timing and cost arithmetic."
---

# backtest integrity

Review existing evidence offline. Name the claim and a possible counterexample first. Never modify source records or call external services.

Supply globally traceable trade IDs, split train or test, available (latest release of any feature or eligibility input), decision, fill, gross, cost and net. Require available <= decision < fill <= outcome. Never substitute accounting period end for release. Tied decision and fill timestamps require finer evidence.

Legacy [example.json](example.json) uses one holdoutMs, closed trades with exit and integer monetary amounts. Its minCost and costs are nonnegative.

Version 2 [v2.json](v2.json) accepts a reporting unit, decimal minCost and folds. Declare each fold's unique id, holdoutMs and exclusive endMs before examining performance. Reference the fold on each row. IDs must be unique within a fold. Supply exactly one outcome timestamp, exit for a closed trade or mark for a position valued while open. Use point-in-time marks and include costs incurred through that instant. Marked results are not realized returns. Signed decimal cost includes fees, funding and rebates. Require cost >= minCost and net = gross minus cost.

Every fold needs both partitions. Training outcomes precede holdout. Test decisions start at or after holdout and outcomes precede endMs. Review overlapping test folds before pooling. Separately verify universe membership, expiries, corporate actions, rolls, FX rates, marks, input revisions, fit windows, slippage and trial selection. Evidence must share one reporting unit. Optional row unit must agree with the input. Arithmetic checks cannot establish a fair valuation or profitability.

## Run

From this directory run `node scripts/check.mjs input.json` (Node 22+). Use one UTF-8 JSON object with unique keys and a rows array. Omitted version means legacy. Set numeric version 2 for extended inputs. Times are nonnegative integer epoch milliseconds. JSON numbers must be safe integers without exponents. Decimal fields use quoted plain base-ten strings with up to 36 whole and 18 fractional digits. Reject excess precision before conversion.

Keep vendor mappings separate. Reconcile source counts and record conversions. Never invent missing fields. Exit 0 means listed checks passed, 2 means findings, 1 means invalid input. Report counts, first affected row (one-based where available), scope and unknowns. Use only synthetic cases for public regressions. No result authorizes deployment.
