// Standalone Node 22+ skill. Print counts and row indexes only.
import { readFileSync } from 'node:fs';
import { ok } from 'node:assert/strict';

const integer = n => Number.isSafeInteger(n) && n >= 0;
const id = s => typeof s === 'string' && s.length > 0 && s.trim() === s;
const issues = {};
function flag(code, row) {
  const issue = issues[code] ??= { count: 0, firstRow: row };
  issue.count++;
}

try {
  ok(process.argv.length === 3);
  const input = readInput(process.argv[2]);
  ok(Array.isArray(input.rows));
  ok(input.version === undefined || input.version === 1 || input.version === 2);
  const summary = audit(input);
  const failed = Object.keys(issues).length > 0;
  console.log(JSON.stringify({ verdict: failed ? 'FINDINGS' : 'CHECKS_PASSED', summary, issues }));
  process.exitCode = failed ? 2 : 0;
} catch {
  console.error(JSON.stringify({ verdict: 'INPUT_ERROR' }));
  process.exitCode = 1;
}

// JSON.parse validates syntax but loses repeated keys and rounds numeric tokens.
// Rescan the valid source, decoding escaped property names within each object.
function readInput(path) {
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
  const value = JSON.parse(raw);
  const objects = [];
  for (const token of raw.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
    const text = token[0];
    if (text === '{') objects.push(new Set());
    else if (text === '}') objects.pop();
    else if (token[1]) {
      const name = JSON.parse(text.slice(0, -token[1].length));
      const keys = objects.at(-1);
      ok(!keys.has(name));
      keys.add(name);
    } else if (text[0] !== '"') {
      ok(/^-?\d+$/.test(text) && Number.isSafeInteger(Number(text)));
    }
  }
  return value;
}

// Scale plain decimal strings once. Keep every comparison exact.
function decimal(value) {
  ok(typeof value === 'string' && /^-?(?:0|[1-9]\d{0,35})(?:\.\d{1,18})?$/.test(value));
  const [whole, fraction = ''] = value.replace(/^-/, '').split('.');
  const magnitude = BigInt(whole + fraction.padEnd(18, '0'));
  return value.startsWith('-') ? -magnitude : magnitude;
}

function audit({ version, holdoutMs, minCost, rows, folds, unit }) {
  const modern = version === 2;
  ok(rows.length);
  if (modern) ok(id(unit) && Array.isArray(folds) && folds.length && holdoutMs === undefined);
  else {
    ok(integer(minCost) && folds === undefined);
    folds = [{ id: 'single', holdoutMs }];
  }
  const floor = modern ? decimal(minCost) : BigInt(minCost);
  const partitions = new Map();
  for (const f of folds) {
    ok(id(f.id) && !partitions.has(f.id) && integer(f.holdoutMs));
    if (modern) ok(integer(f.endMs) && f.endMs > f.holdoutMs);
    partitions.set(f.id, { ...f, train: 0, test: 0 });
  }
  const ids = new Set();
  let holdout = 0, training = 0, marked = 0;
  for (const [i, r] of rows.entries()) {
    const n = i + 1;
    if (modern && r.unit !== undefined && r.unit !== unit) flag('unit_mismatch', n);
    ok(id(r.id) && ['train', 'test'].includes(r.split));
    const fold = partitions.get(modern ? r.fold : 'single');
    ok(fold && [r.available, r.decision, r.fill].every(integer));
    const isMark = modern && r.mark !== undefined;
    if (isMark) {
      ok(r.exit === undefined);
      marked++;
    }
    const outcome = isMark ? r.mark : r.exit;
    ok(integer(outcome));
    if (!modern) ok(integer(r.cost) && Number.isSafeInteger(r.gross) && Number.isSafeInteger(r.net));
    const amount = modern ? decimal : BigInt;
    const key = JSON.stringify([fold.id, r.id]);
    if (ids.has(key)) flag('duplicate_trade', n);
    ids.add(key);
    if (r.available > r.decision) flag('future_feature', n);
    if (r.fill <= r.decision || outcome < r.fill) flag('execution_order', n);
    fold[r.split]++;
    if (r.split === 'train') {
      training++;
      if (outcome >= fold.holdoutMs) flag('training_overlaps_test', n);
    } else {
      holdout++;
      if (r.decision < fold.holdoutMs) flag('test_before_split', n);
      if (modern && outcome >= fold.endMs) flag('outside_test_window', n);
    }
    const cost = amount(r.cost);
    if (cost < floor) flag('cost_below_floor', n);
    if (amount(r.net) !== amount(r.gross) - cost) flag('pnl_mismatch', n);
  }
  for (const f of partitions.values()) {
    if (!f.train || !f.test) flag('missing_partition', null);
  }
  return modern ? { training, holdout, marked, folds: partitions.size } : { training, holdout };
}
