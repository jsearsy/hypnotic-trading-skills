import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const skills = ['market-data-integrity', 'backtest-integrity', 'execution-safety'];
function probe(index, name, change, code, issue, inspect, transform = text => text) {
  test(skills[index] + ': ' + name, t => {
    const skill = fileURLToPath(new URL('../skills/' + skills[index] + '/', import.meta.url));
    const source = JSON.parse(readFileSync(join(skill, 'example.json'), 'utf8'));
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
