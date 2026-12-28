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

function audit({ holdoutMs, minCost, rows }) {
  ok(integer(holdoutMs) && integer(minCost) && rows.length);
  const ids = new Set();
  let holdout = 0, training = 0;
  for (const [i, r] of rows.entries()) {
    const n = i + 1;
    ok(id(r.id) && ['train', 'test'].includes(r.split));
    ok([r.available, r.decision, r.fill, r.exit, r.cost].every(integer));
    ok(Number.isSafeInteger(r.gross) && Number.isSafeInteger(r.net));
    if (ids.has(r.id)) flag('duplicate_trade', n);
    ids.add(r.id);
    if (r.available > r.decision) flag('future_feature', n);
    if (r.fill <= r.decision || r.exit < r.fill) flag('execution_order', n);
    if (r.split === 'train') {
      training++;
      if (r.exit >= holdoutMs) flag('training_overlaps_test', n);
    } else {
      holdout++;
      if (r.decision < holdoutMs) flag('test_before_split', n);
    }
    if (r.cost < minCost) flag('cost_below_floor', n);
    if (BigInt(r.net) !== BigInt(r.gross) - BigInt(r.cost)) flag('pnl_mismatch', n);
  }
  if (!holdout || !training) flag('missing_partition', null);
  return { training, holdout };
}
