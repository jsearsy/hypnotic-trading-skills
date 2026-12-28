# Hypnotic Trading Skills

Three standalone Agent Skills for reviewing recorded evidence. Each includes a read-only Node.js 22+ checker, a synthetic example and a short review guide. No packages, account access, telemetry or order routing.

| Skill | Question | A passing check still leaves open |
| --- | --- | --- |
| [market-data-integrity](skills/market-data-integrity/SKILL.md) | Did each expected bar or sequenced tick arrive live before the cutoff? | Calendar correctness, exchange provenance, intrabar revisions |
| [backtest-integrity](skills/backtest-integrity/SKILL.md) | Do feature times, fills, marks, walk-forward folds and costs agree? | Survivorship bias, actual feature availability, economic realism |
| [execution-safety](skills/execution-safety/SKILL.md) | Did fractional orders respect gates, increments and exposure limits and reconcile? | Broker state, portfolio exposure, real-world enforcement |

## Market-neutral inputs

The original examples remain valid. Set numeric version 2 to use extended schemas. All symbols are opaque instrument identifiers. Specify settlement and expiry in the ID when needed. No exchange calendar, price scale, currency conversion or contract convention is assumed in version 2.

| Input | Evidence to supply |
| --- | --- |
| [Session bars](skills/market-data-integrity/v2.json) | Ordered windows with explicit millisecond intervals. Represent breaks and early closes explicitly. Use continuous windows for 24/7 markets. |
| [Ticks](skills/market-data-integrity/ticks.json) | Independent sequence bounds per instrument. Same-time events remain distinct. Without authoritative sequence coverage, leave tick completeness unknown. |
| [Backtest](skills/backtest-integrity/v2.json) | One reporting unit, one or more train/test folds, exits or valuation marks, signed costs including rebates. |
| [Execution](skills/execution-safety/v2.json) | Quantity steps, price ticks and linear multipliers per instrument. For nonlinear contracts declare model normalized and supply independently calculated exposure on each submission. |

V2 decimal fields use quoted plain strings with up to 36 whole and 18 fractional digits. Exact integer arithmetic preserves fractional units and signed prices. Epoch timestamps stay in integer milliseconds. Preserve source order for ties. Do not claim sub-millisecond causality from these inputs.

### Adapter boundary

Keep vendor-specific code and credentials in a separate project. A mapping layer is responsible for instrument identity, calendars, sequence scope, delays, conversions and point-in-time valuations. Reconcile every source row, including rejects, repairs and duplicates. Record mapping assumptions and rejected counts privately. Never invent receipt times or sequences. The checkers neither fetch data nor import an adapter. They cannot infer margin, option exercise, liquidation rules or performance from an instrument name.

## Privacy boundary

The checkers use only Node built-ins. They read one local input, write a summary to the console and never launch subprocesses, contact services or fetch the companion skills. Use a local path outside synchronized folders for sensitive data. The host agent and terminal have their own privacy settings. Cloning and GitHub CI are separate online operations. CI runs synthetic tests only.

## Try it

Copy individual folders from `skills/` into your agent's skill directory, or clone the repository and run the checks directly.

```sh
node skills/market-data-integrity/scripts/check.mjs skills/market-data-integrity/example.json
node skills/backtest-integrity/scripts/check.mjs skills/backtest-integrity/example.json
node skills/execution-safety/scripts/check.mjs skills/execution-safety/example.json
node skills/market-data-integrity/scripts/check.mjs skills/market-data-integrity/v2.json
node skills/market-data-integrity/scripts/check.mjs skills/market-data-integrity/ticks.json
node skills/backtest-integrity/scripts/check.mjs skills/backtest-integrity/v2.json
node skills/execution-safety/scripts/check.mjs skills/execution-safety/v2.json
node --test test/skills.test.mjs
```

Each checker takes a single normalized JSON file small enough to fit in memory. Use UTF-8, distinct object keys and safe integers in plain decimal notation. See each guide and example for units and required fields. Check your source mapping separately. Undocumented extra fields are ignored. Normalize them explicitly when they matter. Reports contain aggregate counts and one-based row references without input values. Exit 0 means listed checks passed, 1 means unreadable or invalid input, and 2 means findings.

For example, change the second market receipt's source to `repair`. Expect two accounted minutes, one live, one repaired, zero missing and exit 2. An intact archive alone cannot establish live coverage.

## Improving the checks

When a review produces a surprising result, state the claim and identify the smallest observation that would disprove it. Reproduce with invented values. Add a failing regression, narrow the fix and run the full suite on Node 22. Preserve evidence of both false positives and false negatives. Review changes to thresholds and interpretations separately from code fixes.

Publish only reusable code, synthetic cases and non-sensitive explanations. Keep raw journals, credentials, client identifiers, private paths and strategy data out of tests, issues and logs. These checks cannot establish profitability or authorize a deployment.

Companion repository: [Hypnotic Assembly verification skills](https://github.com/jsearsy/hypnotic-skills).
