# Stocks Race 24h — dip-buy bot

[![make.fun · stocks-race-24h-20261202-0400](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![rank](https://make.fun/badge/stocks-race-24h-20261202-0400/lusiana27/stocks-race-24h-20261202/rank.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![reward](https://make.fun/badge/stocks-race-24h-20261202-0400/lusiana27/stocks-race-24h-20261202/reward.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)

Referral code: `j11vkafs`

Entry for the make.fun **Stocks Race 24h** competition
(`stocks-race-24h-20261202-0400`): a bot trading the four tokenized stocks
NVDAX, QQQX, SPYX and TSLAX against USDC, one-minute bars, starting from
$1,000, long only.

## Strategy

Dip-buy with a recovery exit — built from the dev window alone, no copied bot:

- **Entry:** an asset's close sits at least **60 bps below its trailing
  20-bar high**. Buy **30% of equity** (capped by the 50% position-weight
  cap and by cash on hand).
- **Exit:** take profit at **+200 bps over cost**, stop loss at **−100 bps
  under cost**, or a **360-bar time stop**. A **5-bar cooldown** after an
  exit stops one choppy stretch from re-entering on every bar.
- **What it does NOT do:** chase breakouts. In the dev window, buying new
  highs mean-reverted hard (a breakout leg tested in the sweep lost ~$11),
  while buying dips inside the day's upward drift won.

A full round trip pays ~42 bps (10 bps fee + 5 bps slippage + impact each
way), so the 60 bps entry dip and the 200 bps profit target both sit
comfortably above the round-trip cost.

## Dev-window result (grade-local, exact engine)

| Metric | Value |
| --- | --- |
| Net PnL | **+$10.89** |
| Trades | 23 (≥ 20 guardrail) |
| Win rate | 58.3% (7 of 12 round trips) |
| Max drawdown | 1.10% (guardrail ≤ 25%) |
| Fees paid | $7.29 |
| Net PnL at 2× fees | +$3.60 |
| Rejected orders | 0 |

Per symbol (dev): TSLAX +$4.75 (4 trades), NVDAX +$3.35 (17),
QQQX +$2.79 (2), SPYX $0 (0 — it never dipped 60 bps below its trailing
high in this window). Two grade-local runs give byte-identical action logs
(`action_log_sha256 75a3e5b4…`), so the bot is deterministic.

Parameters were swept, not knife-edge fit: all 10 one-step neighbours
(dip ±10 bps, TP 150/250, stop 80/120, hold 240/480, lookback 10/30) stay
profitable (mean +$6.07, worst +$1.33).

## How it runs

`main.ts` speaks `agent-fun/bars-replay/v1` through the kit shim
(`vendor/makefun-bars.ts`, copied byte-for-byte). Deterministic: no clock,
no environment, no randomness. Node 22, standard library only.

## Files

- `main.ts` — the bot
- `vendor/makefun-bars.ts` — kit SDK shim (byte-for-byte copy)
- `README.md` — this file
- `LICENSE` — MIT
- `.makefun/owner.json` — claim file
