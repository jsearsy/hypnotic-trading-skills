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

function audit({ version, unit, instruments, maxAgeMs, maxNotional, rows }) {
  const SCALE = 10n ** 18n;
  const modern = version === 2;
  ok(integer(maxAgeMs) && maxAgeMs > 0 && rows.length);
  const terms = new Map();
  if (modern) {
    ok(id(unit) && Array.isArray(instruments) && instruments.length);
    for (const spec of instruments) {
      ok(id(spec.symbol) && !terms.has(spec.symbol));
      ok(spec.unit === undefined || spec.unit === unit);
      const step = decimal(spec.step), tick = decimal(spec.tick);
      const external = spec.model === 'normalized';
      ok(external || spec.model === undefined || spec.model === 'linear');
      if (external) ok(spec.multiplier === undefined);
      const multiplier = external ? null : decimal(spec.multiplier);
      ok(step > 0n && tick > 0n && (external || multiplier > 0n));
      terms.set(spec.symbol, { symbol: spec.symbol, step, tick, multiplier });
    }
  } else ok(integer(maxNotional) && instruments === undefined);
  const limit = modern ? decimal(maxNotional) : BigInt(maxNotional);
  ok(limit > 0n);
  function quantity(value) {
    if (!modern) ok(integer(value));
    const qty = modern ? decimal(value) : BigInt(value);
    ok(qty > 0n);
    return qty;
  }
  let normalized = 0;
  const orders = new Map();
  const intents = new Set();
  const fills = new Set();
  let previous = -1;
  for (const [i, r] of rows.entries()) {
    const n = i + 1;
    if (modern && r.unit !== undefined && r.unit !== unit) flag('unit_mismatch', n);
    ok(integer(r.at) && id(r.order));
    if (r.at < previous) flag('event_order', n);
    previous = r.at;
    if (r.kind === 'submit') {
      const signal = modern ? r.signalAt : r.barEnd;
      ok(id(r.intent) && integer(r.received) && integer(signal));
      const qty = quantity(r.qty);
      const spec = terms.get(r.symbol);
      if (modern) ok(spec);
      else ok(integer(r.price) && r.price > 0);
      ok(typeof r.halted === 'boolean' && typeof r.ready === 'boolean');
      ok(['live', 'repair'].includes(r.source));
      if (r.halted || !r.ready || r.source !== 'live') flag('gate_violation', n);
      if (r.received < signal || r.at < r.received || r.at - signal >= maxAgeMs)
        flag('invalid_signal_age', n);
      if (modern) {
        const price = decimal(r.price);
        if (qty % spec.step !== 0n) flag('quantity_step', n);
        if (price % spec.tick !== 0n) flag('price_tick', n);
        if (spec.multiplier === null) {
          const exposure = decimal(r.exposure);
          ok(exposure >= 0n);
          normalized++;
          if (exposure > limit) flag('order_limit', n);
        } else {
          ok(r.exposure === undefined);
          const absolute = price < 0n ? -price : price;
          if (qty * absolute * spec.multiplier > limit * SCALE * SCALE) flag('order_limit', n);
        }
      } else if (qty * BigInt(r.price) > limit) flag('order_limit', n);
      if (intents.has(r.intent)) flag('duplicate_intent', n);
      intents.add(r.intent);
      if (orders.has(r.order)) flag('duplicate_order', n);
      else orders.set(r.order, { remaining: qty, closed: false, spec });
      continue;
    }
    ok(['fill', 'cancel', 'reject'].includes(r.kind));
    const state = orders.get(r.order);
    if (!state || state.closed) flag('unknown_or_closed_order', n);
    const mismatch = modern && state && r.symbol !== undefined && r.symbol !== state.spec.symbol;
    if (mismatch) flag('instrument_mismatch', n);
    if (r.kind === 'fill') {
      ok(id(r.fillId));
      const qty = quantity(r.qty);
      if (modern && r.price !== undefined) {
        const price = decimal(r.price);
        if (state && price % state.spec.tick !== 0n) flag('fill_tick', n);
      }
      if (state && modern && qty % state.spec.step !== 0n) flag('fill_step', n);
      if (fills.has(r.fillId)) {
        flag('duplicate_fill', n);
        continue;
      }
      fills.add(r.fillId);
      if (!state || mismatch) continue;
      if (qty > state.remaining) flag('overfill', n);
      state.remaining = qty >= state.remaining ? 0n : state.remaining - qty;
      if (!state.remaining) state.closed = true;
    } else if (state && !mismatch) state.closed = true;
  }
  const open = [...orders.values()].filter(state => !state.closed).length;
  if (open) flag('unreconciled_orders', null);
  const summary = { orders: orders.size, fills: fills.size, open };
  if (modern) summary.normalized = normalized;
  return summary;
}
