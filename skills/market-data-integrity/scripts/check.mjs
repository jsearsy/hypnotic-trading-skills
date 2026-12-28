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

function audit({ startMs, endMs, symbols, maxLagMs, rows }) {
  const minute = 60000;
  ok(integer(startMs) && integer(endMs) && endMs > startMs);
  ok(startMs % minute === 0 && endMs % minute === 0);
  ok(integer(maxLagMs) && maxLagMs > 0 && Array.isArray(symbols) && symbols.length);
  const universe = new Set(symbols);
  ok(symbols.every(id) && universe.size === symbols.length);
  const expected = (endMs - startMs) / minute * symbols.length;
  ok(integer(expected));
  const slots = new Map();
  let live = 0, repaired = 0, late = 0, duplicates = 0, revisions = 0, previous = -1;
  for (const [i, r] of rows.entries()) {
    const { symbol, start, received, close, source } = r;
    ok(id(symbol) && integer(start) && integer(received) && integer(close) && close > 0);
    ok(['live', 'repair'].includes(source));
    if (received < previous) flag('receipt_order', i + 1);
    previous = received;
    if (!universe.has(symbol) || start < startMs || start >= endMs || start % minute) {
      flag('outside_grid', i + 1);
      continue;
    }
    const lag = received - start - minute;
    if (lag < 0) {
      flag('premature', i + 1);
      continue;
    }
    const key = JSON.stringify([symbol, start]);
    if (slots.has(key)) {
      if (slots.get(key) === close) duplicates++;
      else {
        revisions++;
        flag('changed_close', i + 1);
      }
      continue;
    }
    slots.set(key, close);
    if (source === 'repair') repaired++;
    else if (lag >= maxLagMs) late++;
    else live++;
  }
  const missing = expected - slots.size;
  if (live !== expected) flag('incomplete_live_coverage', null);
  return { expected, live, repaired, late, missing, duplicates, revisions };
}
