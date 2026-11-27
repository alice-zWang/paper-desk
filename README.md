# Paper Desk

Practice trading with pretend money and backtest simple strategy rules, right in your browser.

**Live:** https://alice-zwang.github.io/paper-desk/

No sign-up, no broker connection, no real money. Everything runs locally in the page; nothing you load is uploaded anywhere.

> **Not financial advice.** Paper Desk is an educational tool. Results on simulated or historical prices don't predict future returns.

## Features

### Paper trade
- Start with $10,000 of pretend cash (adjustable).
- Prices reveal one day at a time, so you can't peek at the future. Step manually or press Play.
- Buy, sell, "Max" (largest affordable order) and close position. Optional short selling.
- Live account panel: cash, shares, average cost, open and realized P&L, fees, and a buy-and-hold comparison over the same days.
- Configurable fee per order and slippage in basis points.
- Keyboard: `→` next day, `Space` play/pause, `B` buy, `S` sell.

### Backtest
| Strategy | Rule |
| --- | --- |
| Moving-average crossover | Long while the fast SMA is above the slow SMA (short below, if shorting is on). |
| RSI pullback | Buy when RSI drops below the entry level, sell when it recovers above the exit level. |
| Channel breakout | Buy when the close beats the N-day high, exit below the M-day low. |
| Buy and hold | The benchmark. |

Results: total and yearly return, worst drop (max drawdown), Sharpe ratio, number of trades, win rate and time invested, each next to buy and hold. Plus an equity curve, a price chart with entry and exit markers, and a full trade list.

**How fills work:** a signal is read at a day's close and filled at the *next* day's open, adjusted by slippage, so the test never trades on prices it couldn't have seen. Fees are charged per order. Position size is a percentage of available cash, in whole shares.

## Price data

Three simulated series ship with the app (clearly labeled, generated from a fixed seed so they're the same every time):

- **SIM-TRND**: long trends
- **SIM-CHOP**: range-bound, mean-reverting
- **SIM-WILD**: high volatility

To use a real stock, download its daily history as CSV and load it with **Load CSV**. The parser needs a `Date` column and a `Close` column (`Close/Last`, `Adj Close` and `Price` also work); `Open`, `High` and `Low` are used when present. Exports from Yahoo Finance, Stooq and Nasdaq work as-is, including `MM/DD/YYYY` dates and `$`-prefixed prices. At least 80 rows are required.

## Run locally

It's a static site with no build step:

```bash
git clone https://github.com/alice-zWang/paper-desk.git
cd paper-desk
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly also works.

## Tests

The data, indicator, strategy and backtest code lives in `core.js` with no DOM access, so it runs in Node:

```bash
npm test
```

Requires Node 18 or newer. There are no dependencies.

## Project layout

```
index.html   page markup
styles.css   styles (deliberately dark-only)
core.js      simulated data, CSV parser, indicators, strategies, backtest engine, metrics
app.js       UI: paper trading, charts (canvas), backtest controls, routing
tests/       node:test suite for core.js
```

## Contributing

Issues and pull requests are welcome. Ideas that would fit well: limit and stop orders, saved paper sessions, more strategies, parameter sweeps with an overfitting warning, and a trade journal. Please keep `core.js` free of DOM code and add a test for new engine behavior.

## License

[MIT](LICENSE)
