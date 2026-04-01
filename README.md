# Stock Dashboard

Stock dashboard built with Next.js App Router and Yahoo Finance data.

## Features

- Search stocks by ticker/company name
- Add/remove symbols in a persistent watchlist (localStorage)
- OHLC candlestick chart with minute presets:
  `1m, 2m, 3m, 5m, 10m, 15m, 30m`
- Chart auto-refreshes every 20 seconds for the selected symbol
- Watchlist quotes refresh every 60 seconds
- Crosshair OHLC/volume legend and volume histogram pane

## Tech

- Next.js 14 (App Router)
- TypeScript
- Zustand (watchlist + selected symbol + chart preset)
- `yahoo-finance2` (server-side route handlers)
- `lightweight-charts` (candlestick rendering)

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Notes

- Data source is unofficial Yahoo Finance endpoints via `yahoo-finance2`.
- Intraday history limits come from Yahoo; some presets use server-side bar aggregation.
- If you see TradingView attribution on chart, that comes from `lightweight-charts`.
