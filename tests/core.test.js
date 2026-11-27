// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../core.js');

const flat = (closes) => closes.map((c, i) => ({ d: `2024-01-${String(i + 1).padStart(2, '0')}`, o: c, h: c, l: c, c }));

test('sma averages the last n values and leaves the warm-up empty', () => {
  assert.deepEqual(core.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
});

test('rsi stays between 0 and 100 and hits 100 on a steady climb', () => {
  const up = Array.from({ length: 30 }, (_, i) => 100 + i);
  const r = core.rsi(up, 14);
  assert.equal(r[13], null);
  assert.equal(r[29], 100);
  const mixed = core.rsi(core.DATASETS.wild.bars().map((b) => b.c), 14).filter((v) => v != null);
  assert.ok(mixed.every((v) => v >= 0 && v <= 100));
});

test('simulated data is deterministic and well formed', () => {
  const a = core.DATASETS.trend.bars(), b = core.DATASETS.trend.bars();
  assert.deepEqual(a, b);
  for (const bar of a) assert.ok(bar.l <= Math.min(bar.o, bar.c) && bar.h >= Math.max(bar.o, bar.c));
});

test('parseCSV reads Yahoo-style and Nasdaq-style files', () => {
  const rows = Array.from({ length: 90 }, (_, i) => i);
  const day = (i) => [String(1 + Math.floor(i / 28)).padStart(2, '0'), String(1 + (i % 28)).padStart(2, '0')];

  const yahoo = 'Date,Open,High,Low,Close,Adj Close,Volume\n' +
    rows.map((i) => { const [m, d] = day(i); return `2024-${m}-${d},10,11,9,${10 + i / 10},${10 + i / 10},100`; }).join('\n');
  const y = core.parseCSV(yahoo);
  assert.equal(y.length, 90);
  assert.equal(y[0].d, '2024-01-01');

  const nasdaq = 'Date,Close/Last,Volume,Open,High,Low\n' +
    rows.slice().reverse().map((i) => { const [m, d] = day(i); return `${m}/${d}/2024,"$${(20 + i).toFixed(2)}",1000,$20,$140,$19`; }).join('\n');
  const n = core.parseCSV(nasdaq);
  assert.equal(n.length, 90);
  assert.equal(n[0].d, '2024-01-01', 'sorted oldest first');
  assert.equal(n[0].c, 20);

  assert.throws(() => core.parseCSV('Foo,Bar\n1,2'), /Date column/);
});

test('backtest fills signals at the next bar open, never the same bar', () => {
  const bars = flat([10, 10, 10, 10, 10]).map((b, i) => ({ ...b, o: 10 + i, h: 20, l: 1 }));
  const r = core.backtest(bars, [1, 1, 1, 1, 1], { cap: 1000, size: 1, fee: 0, slip: 0 });
  assert.equal(r.marks[0].i, 1, 'entry happens on bar 1');
  assert.equal(r.trades[0].inPx, 11, 'filled at bar 1 open');
});

test('buy-and-hold strategy matches the buy-and-hold benchmark', () => {
  const bars = core.DATASETS.chop.bars();
  const target = core.STRATS.hold.run(bars).target;
  const r = core.backtest(bars, target, { cap: 10000, size: 1, fee: 1, slip: 5 });
  assert.ok(Math.abs(r.eq.at(-1) - r.bh.at(-1)) < 1e-6);
});

test('fees and slippage reduce returns', () => {
  const bars = core.DATASETS.trend.bars();
  const t = core.STRATS.sma.run(bars, { fast: 10, slow: 30 }, false).target;
  const free = core.backtest(bars, t, { cap: 10000, size: 1, fee: 0, slip: 0 });
  const costly = core.backtest(bars, t, { cap: 10000, size: 1, fee: 5, slip: 20 });
  assert.ok(costly.eq.at(-1) < free.eq.at(-1));
});

test('metrics report the worst peak-to-trough drop', () => {
  const m = core.metrics([100, 120, 60, 90, 130], [], 4);
  assert.ok(Math.abs(m.mdd - -0.5) < 1e-12);
  assert.ok(Math.abs(m.total - 0.3) < 1e-12);
});
