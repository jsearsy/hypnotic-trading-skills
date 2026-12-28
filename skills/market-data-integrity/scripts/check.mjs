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

function coverage(input) {
  const { version, mode, ranges, symbols, startMs, endMs } = input;
  if (version === 2 && mode === 'ticks') {
    ok(Array.isArray(ranges) && ranges.length && input.windows === undefined);
    const bounds = new Map();
    let expected = 0;
    for (const { symbol, first, last } of ranges) {
      ok(id(symbol) && !bounds.has(symbol) && integer(first) && integer(last) && first <= last);
      bounds.set(symbol, { first, last });
      expected += last - first + 1;
    }
    return { expected, read(r) {
      ok(integer(r.sequence) && integer(r.event));
      const range = bounds.get(r.symbol);
      return {
        inside: range && r.sequence >= range.first && r.sequence <= range.last,
        slot: r.sequence, end: r.event, price: decimal(r.price),
      };
    }};
  }

  ok(Array.isArray(symbols) && symbols.length && symbols.every(id));
  const universe = new Set(symbols);
  ok(universe.size === symbols.length);
  let windows;
  if (version === 2) {
    ok(mode === 'bars' && ranges === undefined);
    windows = input.windows;
  } else {
    ok(mode === undefined && input.windows === undefined && ranges === undefined);
    ok(startMs % 60000 === 0);
    windows = [{ start: startMs, end: endMs, intervalMs: 60000 }];
  }
  ok(Array.isArray(windows) && windows.length);
  let expected = 0, priorEnd = 0;
  for (const { start, end, intervalMs } of windows) {
    ok(integer(start) && integer(end) && start >= priorEnd && end > start);
    ok(integer(intervalMs) && intervalMs > 0 && (end - start) % intervalMs === 0);
    expected += (end - start) / intervalMs * universe.size;
    priorEnd = end;
  }
  return { expected, read(r) {
    ok(integer(r.start));
    if (version !== 2) ok(integer(r.close) && r.close > 0);
    // Binary search because long histories can contain thousands of sessions.
    let lo = 0, hi = windows.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (windows[mid].end <= r.start) lo = mid + 1;
      else hi = mid;
    }
    const w = windows[lo];
    return {
      inside: universe.has(r.symbol) && w && r.start >= w.start && (r.start - w.start) % w.intervalMs === 0,
      slot: r.start, end: w && r.start + w.intervalMs,
      price: version === 2 ? decimal(r.close) : r.close,
    };
  }};
}

function audit(input) {
  const { maxLagMs, rows, mode } = input;
  const { expected, read } = coverage(input);
  ok(integer(expected) && integer(maxLagMs) && maxLagMs > 0);
  const slots = new Map();
  let live = 0, repaired = 0, late = 0, duplicates = 0, revisions = 0, previous = -1;
  for (const [i, r] of rows.entries()) {
    const { symbol, received, source } = r;
    ok(id(symbol) && integer(received) && ['live', 'repair'].includes(source));
    const { inside, slot, end, price } = read(r);
    if (received < previous) flag('receipt_order', i + 1);
    previous = received;
    if (!inside) {
      flag('outside_grid', i + 1);
      continue;
    }
    const lag = received - end;
    if (lag < 0) {
      flag('premature', i + 1);
      continue;
    }
    const key = JSON.stringify([symbol, slot]);
    if (slots.has(key)) {
      const prior = slots.get(key);
      if (prior.price === price && prior.end === end) duplicates++;
      else {
        revisions++;
        flag(mode === 'ticks' ? 'changed_tick' : 'changed_close', i + 1);
      }
      continue;
    }
    slots.set(key, { price, end });
    if (source === 'repair') repaired++;
    else if (lag >= maxLagMs) late++;
    else live++;
  }
  const missing = expected - slots.size;
  if (live !== expected) flag('incomplete_live_coverage', null);
  return { expected, live, repaired, late, missing, duplicates, revisions };
}
