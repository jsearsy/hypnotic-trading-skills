---
name: backtest-integrity
description: "Review closed backtest trades for point-in-time leakage, holdout overlap, impossible fills and cost accounting."
---

# backtest integrity

Review existing evidence offline. Do not modify source data or call external services.
First name the claim and the observation that would refute it.

Use a predeclared holdoutMs and a nonnegative minCost per round trip in the same integer unit as P&L. Supply one row per closed trade with unique id, split train or test, available (latest availability of any feature or eligibility input), decision, fill, exit, gross, cost and net. Never substitute the period end for the actual release time.

Training outcomes must precede holdout. Test decisions may begin at holdout. Require available <= decision < fill <= exit. Resolve timestamp ties with finer evidence before dismissing a finding. Check net = gross minus nonnegative costs. Confirm the cost floor against the experiment plan.

Separately trace delistings, universe membership, corporate actions, feature revisions, fit windows, abandoned trials, overlapping labels, slippage and spread assumptions. Report each unverified control. The script cannot infer these from trade rows. No performance or profitability conclusion follows from arithmetic consistency.

## Run

From this skill directory use `node scripts/check.mjs input.json` (Node 22+).
See [example.json](example.json) for a synthetic input. Use a single UTF-8 JSON object with unique keys, rows in an array and nonnegative integer epoch milliseconds. All numbers must be safe integers. If conversion is needed, document the mapping and reconcile input and output counts. Never invent missing fields or thresholds.

Exit 0 means the listed checks passed, 2 means findings, 1 means invalid input. Report scope, counts, first affected row (one-based where available), unknowns and a minimal synthetic regression for a verified defect. Keep raw trading records private. Never treat a clean result as deployment approval.
