# Hypnotic Trading Skills

Three standalone Agent Skills for reviewing recorded evidence. Each includes a read-only Node.js 22+ checker, a synthetic example and a short review guide. No packages, account access, telemetry or order routing.

| Skill | Question | A passing check still leaves open |
| --- | --- | --- |
| [market-data-integrity](skills/market-data-integrity/SKILL.md) | Did each expected one-minute close arrive live before the cutoff? | Calendar correctness, exchange provenance, intrabar revisions |
| [backtest-integrity](skills/backtest-integrity/SKILL.md) | Do declared feature times, fills, holdouts and costs agree? | Survivorship bias, actual feature availability, economic realism |
| [execution-safety](skills/execution-safety/SKILL.md) | Did simulated orders respect recorded gates and reconcile? | Broker state, portfolio exposure, real-world enforcement |

## Privacy boundary

The checkers use only Node built-ins. They read one local input, write a summary to the console and never launch subprocesses, contact services or fetch the companion skills. Use a local path outside synchronized folders for sensitive data. The host agent and terminal have their own privacy settings. Cloning and GitHub CI are separate online operations. CI runs synthetic tests only.

## Try it

Copy individual folders from `skills/` into your agent's skill directory, or clone the repository and run the checks directly.

```sh
node skills/market-data-integrity/scripts/check.mjs skills/market-data-integrity/example.json
node skills/backtest-integrity/scripts/check.mjs skills/backtest-integrity/example.json
node skills/execution-safety/scripts/check.mjs skills/execution-safety/example.json
node --test test/skills.test.mjs
```

Each checker takes a single normalized JSON file small enough to fit in memory. Use UTF-8, distinct object keys and safe integers in plain decimal notation. See each guide and example for units and required fields. Check your source mapping separately. Extra fields have no decision semantics. Reports contain aggregate counts and one-based row references without input values. Exit 0 means listed checks passed, 1 means unreadable or invalid input, and 2 means findings.

For example, change the second market receipt's source to `repair`. Expect two accounted minutes, one live, one repaired, zero missing and exit 2. An intact archive alone cannot establish live coverage.

## Improving the checks

When a review produces a surprising result, state the claim and identify the smallest observation that would disprove it. Reproduce with invented values. Add a failing regression, narrow the fix and run the full suite on Node 22. Preserve evidence of both false positives and false negatives. Review changes to thresholds and interpretations separately from code fixes.

Publish only reusable code, synthetic cases and non-sensitive explanations. Keep raw journals, credentials, client identifiers, private paths and strategy data out of tests, issues and logs. These checks cannot establish profitability or authorize a deployment.

Companion repository: [Hypnotic Assembly verification skills](https://github.com/jsearsy/hypnotic-skills).
