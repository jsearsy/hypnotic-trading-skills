---
name: market-data-integrity
description: "Audit completed bars at any declared millisecond interval or sequenced ticks for gaps, delays, revisions and historical repairs."
---

# market data integrity

Review existing evidence offline. Name the claim and a possible counterexample first. Never modify source records or call external services.

Establish expected coverage from an independent calendar or sequence contract. Never derive the bounds from arrivals. Use stable opaque symbol IDs and preserve receipt order. Provide symbol, received, source (live or repair) for every row. Require positive maxLagMs. Check vendor delay flags separately.

### Bars

Legacy [example.json](example.json) uses minute-aligned [startMs,endMs), symbols and positive integer close values. For version 2 see [v2.json](v2.json). Set mode bars, symbols and sorted disjoint windows. Each window has inclusive start, exclusive end and positive intervalMs. Anchor the grid at start and include whole intervals only. Use separate windows for breaks, short final bars and irregular session lengths. Provide row start and signed decimal close. Each symbol must cover every slot. Split inputs when active symbols change.

### Ticks

Version 2 mode ticks uses [ticks.json](ticks.json). Provide one inclusive first-to-last range per symbol and rows with sequence, event time and signed decimal price. Sequence, rather than event time, identifies ticks. Require independent contiguous per-symbol numbers. Split at resets. Never renumber observed arrivals or infer a gap from elapsed time. For sparse or globally sequenced streams without independent per-symbol ranges, report coverage unknown.

The first nonpremature observation owns each slot. Receipt lag from bar end or event must be below maxLagMs. A repair never restores live coverage. Report expected = live + repaired + late + missing, plus duplicate and revised observations. Revisions compare the first price and event time only. Independently check volume, OHLC, quote fields and cross-feed agreement.

## Run

From this directory run `node scripts/check.mjs input.json` (Node 22+). Use one UTF-8 JSON object with unique keys and a rows array. Omitted version means legacy. Set numeric version 2 for extended inputs. Times are nonnegative integer epoch milliseconds. JSON numbers must be safe integers without exponents. Decimal fields use quoted plain base-ten strings with up to 36 whole and 18 fractional digits. Reject excess precision before conversion.

Keep vendor mappings separate. Reconcile source counts and record conversions. Never invent missing fields. Exit 0 means listed checks passed, 2 means findings, 1 means invalid input. Report counts, first affected row (one-based where available), scope and unknowns. Use only synthetic cases for public regressions. No result authorizes deployment.
