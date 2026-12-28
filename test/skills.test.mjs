import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const skills = ['market-data-integrity', 'backtest-integrity', 'execution-safety'];
function probe(index, name, change, code, issue, inspect, transform = text => text, fixture = 'example.json') {
  test(skills[index] + ': ' + name, t => {
    const skill = fileURLToPath(new URL('../skills/' + skills[index] + '/', import.meta.url));
    const source = JSON.parse(readFileSync(join(skill, fixture), 'utf8'));
    change(source, source.rows);
    const dir = mkdtempSync(join(tmpdir(), 'skill-test-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const path = join(dir, 'input.json');
    const raw = transform(JSON.stringify(source));
    writeFileSync(path, raw);
    const result = spawnSync(process.execPath, [join(skill, 'scripts/check.mjs'), path], { encoding: 'utf8' });
    assert.equal(readFileSync(path, 'utf8'), raw);
    assert.equal(result.status, code, result.stdout + result.stderr);
    assert.ok(!(result.stdout + result.stderr).includes('PRIVATE_INPUT'));
    const report = JSON.parse(result.stdout || result.stderr);
    if (issue) assert.ok(report.issues[issue], issue);
    if (inspect) inspect(report.summary);
  });
}

for (let i = 0; i < skills.length; i++) {
  probe(i, 'synthetic baseline', () => {}, 0);
  probe(i, 'invalid input', x => x.rows = 'PRIVATE_INPUT', 1);
}
probe(0, 'one symbol missing throughout', x => x.symbols.push('PRIVATE_INPUT'), 2,
  'incomplete_live_coverage', s => assert.equal(s.missing, 2));
probe(0, 'repair never counts as live', (_, r) => r[0].source = 'repair', 2,
  'incomplete_live_coverage', s => assert.equal(s.repaired, 1));
probe(0, 'strict latency cutoff', (_, r) => r[0].received = 80000, 2, 'incomplete_live_coverage');
probe(0, 'early receipt', (_, r) => r[0].received = 59000, 2, 'premature');
probe(0, 'repeat preserved', (_, r) => r.push(r[1]), 0, null, s => assert.equal(s.duplicates, 1));
probe(0, 'revision preserved', (_, r) => r.push({...r[1], close: 101}), 2, 'changed_close');
probe(0, 'off grid', (_, r) => r[0].start++, 2, 'outside_grid');
probe(1, 'future release', (_, r) => r[0].available = 12, 2, 'future_feature');
probe(1, 'holdout boundary', (_, r) => r[0].exit = 100, 2, 'training_overlaps_test');
probe(1, 'same tick fill', (_, r) => r[0].fill = 10, 2, 'execution_order');
probe(1, 'wrong net', (_, r) => r[1].net++, 2, 'pnl_mismatch');
probe(1, 'cost floor', x => x.minCost++, 2, 'cost_below_floor');
probe(1, 'missing test', (_, r) => r.pop(), 2, 'missing_partition');
probe(2, 'repair gate', (_, r) => r[0].source = 'repair', 2, 'gate_violation');
probe(2, 'kill switch', (_, r) => r[0].halted = true, 2, 'gate_violation');
probe(2, 'late signal', x => x.maxAgeMs = 2000, 2, 'invalid_signal_age');
probe(2, 'unresolved quantity', (_, r) => r.pop(), 2, 'unreconciled_orders');
probe(2, 'retry with new order ID', (_, r) => r.splice(1, 0, {...r[0], order: 'B'}), 2, 'duplicate_intent');
probe(2, 'excess quantity', (_, r) => r[1].qty = 11, 2, 'overfill');
probe(2, 'duplicate fill', (_, r) => r.splice(2, 0, r[1]), 2, 'duplicate_fill');
probe(2, 'per-order cap', x => x.maxNotional = 999, 2, 'order_limit');

for (const [i, field, invalid] of [
  [0, '"source":"live"', '"sou\\u0072ce":"repair","source":"live"'],
  [1, '"cost":1', '"cost":20,"cost":1'],
  [1, '"cost":1', '"cost":1.0000000000000001'],
  [2, '"halted":false', '"halted":true,"halted":false'],
]) {
  probe(i, 'reject ambiguous input ' + invalid, () => {}, 1, null, null,
    raw => raw.replace(field, invalid));
}
probe(2, 'duplicate fill cannot close a position', (_, r) => {
  r[1].qty = 5;
  r[2] = r[1];
}, 2, 'duplicate_fill', s => assert.equal(s.open, 1));
probe(2, 'more fills after completion', (_, r) => {
  r[1].qty = 10;
  r[2] = {...r[1], fillId: 'F2'};
}, 2, 'overfill');

function extended(i, name, change, code, issue, inspect, fixture = 'v2.json') {
  probe(i, name, change, code, issue, inspect, undefined, fixture);
}
for (let i = 0; i < skills.length; i++) {
  extended(i, 'extended baseline', () => {}, 0);
  extended(i, 'unknown version', x => x.version = 99, 1);
}
extended(0, 'closed session gap', (_, r) => r[1].start = 1500, 2, 'outside_grid');
extended(0, 'windows overlap', x => x.windows[1].start = 500, 1);
extended(0, 'unrepresentable partial interval', x => x.windows[0].end++, 1);
extended(0, 'mixed interval grid', x => x.windows[1].intervalMs = 500, 2,
  'incomplete_live_coverage', s => assert.equal(s.missing, 1));
extended(0, 'round-the-clock 24h bar', (x, r) => {
  x.windows = [{start: 0, end: 86400000, intervalMs: 86400000}];
  r.pop();
  Object.assign(r[0], {start: 0, received: 86400000});
}, 0);
extended(0, 'equal fractional closes', (_, r) => r.push({...r[1], close: '0.00'}), 0,
  null, s => assert.equal(s.duplicates, 1));
function tick(name, change, code, issue, inspect) {
  extended(0, name, change, code, issue, inspect, 'ticks.json');
}
tick('events with identical timestamps', () => {}, 0);
tick('leading and trailing tick gaps', x => { x.ranges[0].first--; x.ranges[0].last++; }, 2,
  'incomplete_live_coverage', s => assert.equal(s.missing, 2));
tick('sub-cent revision', (_, r) => r.push({...r[1], price: '1.000000020000000001'}), 2, 'changed_tick');
tick('tick backfill', (_, r) => r[0].source = 'repair', 2, 'incomplete_live_coverage');
tick('tick deadline', (_, r) => r[1].received = 510, 2, 'incomplete_live_coverage');
tick('unsafe sequence', (_, r) => r[0].sequence = 2 ** 53, 1);
extended(1, 'late training mark', (_, r) => { delete r[0].exit; r[0].mark = 100; }, 2,
  'training_overlaps_test');
extended(1, 'ambiguous outcome', (_, r) => r[1].exit = 151, 1);
extended(1, 'mark outside test', (_, r) => r[1].mark = 200, 2, 'outside_test_window');
extended(1, 'unsubstantiated rebate', x => x.minCost = '0', 2, 'cost_below_floor');
extended(1, 'smallest cash discrepancy', (_, r) => r[1].net = '-0.249000000000000001', 2, 'pnl_mismatch');
extended(1, 'missing partition in second fold', x => x.folds.push({id:'W2', holdoutMs:200, endMs:300}),
  2, 'missing_partition');
extended(1, 'walk forward', (x, r) => {
  x.folds.push({id:'W2', holdoutMs:200, endMs:300});
  r.push({...r[0], fold:'W2'}, {...r[1], fold:'W2', decision:201, fill:202, mark:203});
}, 0);
extended(2, 'fractional notional at limit', x => x.maxNotional = '123.75', 0);
extended(2, 'signed contract exposure', x => x.maxNotional = '123.749999999999999999', 2, 'order_limit');
extended(2, 'fractional overfill', (_, r) => r[2].qty = '0.200000000000000001', 2, 'overfill');
extended(2, 'incorrect lot', (_, r) => r[0].qty = '0.31', 2, 'quantity_step');
extended(2, 'incorrect tick', (_, r) => r[0].price = '1.001', 2, 'price_tick');
extended(2, 'decimal precision loss', (_, r) => r[0].price = '1.0000000000000000001', 1);
extended(2, 'unknown contract', (_, r) => r[0].symbol = 'MISSING', 1);
function normalized(x) {
  delete x.instruments[0].multiplier;
  x.instruments[0].model = 'normalized';
}
extended(2, 'inverse contract exposure missing', normalized, 1);
extended(2, 'inverse contract exposure above cap', (x, r) => {
  normalized(x);
  r[0].exposure = '125.01';
}, 2, 'order_limit', s => assert.equal(s.normalized, 1));

extended(1, 'mixed reporting units', (_, r) => r[1].unit = 'EUR', 2, 'unit_mismatch');
extended(2, 'mismatched fill instrument', (x, r) => {
  x.instruments.push({...x.instruments[0], symbol:'OTHER'});
  r[1].symbol = 'OTHER';
}, 2, 'instrument_mismatch');
extended(2, 'off-tick fill price', (_, r) => r[1].price = '1.00001', 2, 'fill_tick');
extended(2, 'conflicting contract currency', x => x.instruments[0].unit = 'EUR', 1);
extended(2, 'mixed event units', (_, r) => r[0].unit = 'EUR', 2, 'unit_mismatch');
