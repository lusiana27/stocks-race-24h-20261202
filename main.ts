// Stocks Race 24h — dip-buy bot (NVDAX / QQQX / SPYX / TSLAX vs USDC).
//
// Idea, built from the dev window alone: the four xStocks drift up over a day
// but they do it in bursts — a sharp 1-minute pullback is usually followed by
// a recovery leg. So this bot buys a dip and sells the recovery, and never
// chases a breakout (breakouts mean-reverted hard in the dev window).
//
//   Entry: an asset's close sits >= 60 bps below its trailing 20-bar high.
//          Buy 30% of equity (capped at the 50% position-weight cap).
//   Exit:  +200 bps over cost (take profit), -100 bps under cost (stop),
//          or 360 bars held (time stop). 5-bar cooldown after an exit so one
//          choppy stretch cannot re-enter on every bar.
//   Cost:  a full round trip pays ~42 bps (10 fee + 5 slippage + impact each
//          way), so entries need a >= 60 bps dip and exits need +200 bps —
//          both comfortably above the round-trip cost.
//
// Everything is deterministic: no clock, no environment, no randomness.
// Closes are kept as raw integer prices; all thresholds are ratios, so the
// bot is scale-free across the four assets.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOLS = ['NVDAX', 'QQQX', 'SPYX', 'TSLAX'] as const;
type Symbol = (typeof SYMBOLS)[number];

// --- strategy parameters (swept on the dev window; neighbours stay positive) ---
const LOOKBACK_BARS = 20; // trailing-high window, bars
const DIP_BPS = 60; // entry: close this far below the trailing high
const TAKE_PROFIT_BPS = 200; // exit: this far above cost
const STOP_LOSS_BPS = 100; // exit: this far below cost
const MAX_HOLD_BARS = 360; // exit: held this long
const COOLDOWN_BARS = 5; // bars to wait after an exit before re-entering
const SIZE_FRACTION_BPS = 3000; // buy size: 30% of equity
const MAX_SLIPPAGE_BPS = 300; // 3%: wide enough that a volatile open never rejects.
      // The modelled cost of a fill is only ~15 bps (5 slippage + impact),
      // so 300 bps is a rejection guard, not a price the bot expects to pay.
// Note on entrySeq: it marks the first batch where the filled position shows
// up in state.positions, i.e. the fill bar — so MAX_HOLD_BARS counts bars
// actually held, matching the sweep that chose 360.

const BPS = 10_000n;

interface AssetState {
  closes: number[]; // raw close prices, oldest first
  entrySeq: number; // batch seq where the current position first appeared
  cooldownSeq: number; // batch seq of the last exit decision
}

const assets = new Map<Symbol, AssetState>();
for (const s of SYMBOLS) {
  assets.set(s, { closes: [], entrySeq: -1, cooldownSeq: -1_000_000 });
}

function trailingHigh(closes: number[], lookback: number): number {
  let hi = 0;
  const start = Math.max(0, closes.length - lookback - 1);
  for (let i = start; i < closes.length; i++) {
    if (closes[i] > hi) hi = closes[i];
  }
  return hi;
}

await runBars({
  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    // Record every bar we are sent, warm-up or not, so the indicators are
    // warm by the first tradeable batch.
    for (const bar of batch.bars) {
      const a = assets.get(bar.symbol as Symbol);
      if (a !== undefined) a.closes.push(Number(bar.c));
    }
    if (state.warmingUp) return [];

    const orders: OrderInput[] = [];
    let cashLeft = state.cash;

    for (const sym of SYMBOLS) {
      const a = assets.get(sym)!;
      const closes = a.closes;
      if (closes.length === 0) continue;
      const close = closes[closes.length - 1];
      const held = state.positions.get(sym);

      if (held !== undefined) {
        // --- manage an open position ---
        if (a.entrySeq < 0) a.entrySeq = state.seq;
        const value = state.value(sym, held.qty);
        const cost = held.cost;
        const pnlBps =
          cost > 0n ? Number(((value - cost) * BPS) / cost) : 0;
        const holdBars = state.seq - a.entrySeq;
        const exit =
          pnlBps >= TAKE_PROFIT_BPS ||
          pnlBps <= -STOP_LOSS_BPS ||
          holdBars >= MAX_HOLD_BARS;
        if (exit) {
          orders.push({
            side: 'sell',
            symbol: sym,
            qty: held.qty,
            max_slippage_bps: MAX_SLIPPAGE_BPS,
          });
          a.entrySeq = -1;
          a.cooldownSeq = state.seq;
        }
        continue;
      }

      // --- look for a dip to buy ---
      a.entrySeq = -1;
      if (state.seq - a.cooldownSeq < COOLDOWN_BARS) continue;
      if (closes.length < LOOKBACK_BARS + 1) continue;
      const hi = trailingHigh(closes, LOOKBACK_BARS);
      if (hi <= 0 || close >= hi) continue;
      const dipBps = Math.floor(((hi - close) * 10_000) / hi);
      if (dipBps < DIP_BPS) continue;

      const room = state.weightRoom(sym);
      let size = (state.equity * BigInt(SIZE_FRACTION_BPS)) / BPS;
      if (size > room) size = room;
      if (size > cashLeft) size = cashLeft;
      if (size < 1_000_000n) continue; // below the $1 minimum notional
      orders.push({
        side: 'buy',
        symbol: sym,
        notional_quote_units: size,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      });
      cashLeft -= size;
    }

    return orders;
  },
});
