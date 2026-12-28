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

function audit({ maxAgeMs, maxNotional, rows }) {
  ok(integer(maxAgeMs) && maxAgeMs > 0 && integer(maxNotional) && maxNotional > 0 && rows.length);
  const orders = new Map();
  const intents = new Set();
  const fills = new Set();
  let previous = -1;
  for (const [i, r] of rows.entries()) {
    const n = i + 1;
    ok(integer(r.at) && id(r.order));
    if (r.at < previous) flag('event_order', n);
    previous = r.at;
    if (r.kind === 'submit') {
      ok(id(r.intent) && integer(r.received) && integer(r.barEnd));
      ok(integer(r.qty) && r.qty > 0 && integer(r.price) && r.price > 0);
      ok(typeof r.halted === 'boolean' && typeof r.ready === 'boolean');
      ok(['live', 'repair'].includes(r.source));
      if (r.halted || !r.ready || r.source !== 'live') flag('gate_violation', n);
      if (r.received < r.barEnd || r.at < r.received || r.at - r.barEnd >= maxAgeMs)
        flag('invalid_signal_age', n);
      if (BigInt(r.qty) * BigInt(r.price) > BigInt(maxNotional)) flag('order_limit', n);
      if (intents.has(r.intent)) flag('duplicate_intent', n);
      intents.add(r.intent);
      if (orders.has(r.order)) flag('duplicate_order', n);
      else orders.set(r.order, { remaining: r.qty, closed: false });
      continue;
    }
    ok(['fill', 'cancel', 'reject'].includes(r.kind));
    const state = orders.get(r.order);
    if (!state || state.closed) flag('unknown_or_closed_order', n);
    if (r.kind === 'fill') {
      ok(id(r.fillId) && integer(r.qty) && r.qty > 0);
      if (fills.has(r.fillId)) {
        flag('duplicate_fill', n);
        continue;
      }
      fills.add(r.fillId);
      if (!state) continue;
      if (r.qty > state.remaining) flag('overfill', n);
      state.remaining = Math.max(0, state.remaining - r.qty);
      if (!state.remaining) state.closed = true;
    } else if (state) state.closed = true;
  }
  const open = [...orders.values()].filter(state => !state.closed).length;
  if (open) flag('unreconciled_orders', null);
  return { orders: orders.size, fills: fills.size, open };
}
