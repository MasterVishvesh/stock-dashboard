# Stock dashboard

A single-page **Next.js** app for searching symbols, managing **watchlists**, and viewing **OHLC charts** with **volume** and optional **technical indicators**. Market data is loaded **server-side** from **Yahoo Finance** via `yahoo-finance2` (unofficial API).

---

## What’s included (feature overview)

### Search & watchlist

- **Search bar** (`components/SearchBar.tsx`): query `/api/search` for tickers/names; debounced requests; dropdown results.
- **Duplicate handling**: if a symbol is already in the **active** watchlist, clicking it shows feedback (“already in this watchlist”) and an **Already added** badge; new adds show a short confirmation.
- **Multiple watchlists** (up to **10**), switch via **dropdown**; **New** list; **Delete list** (when more than one list exists).
- **Per-list symbol cap**: **20** symbols (`MAX_SYMBOLS_PER_WATCHLIST`).
- **Drag to reorder** symbols (handle `⋮⋮`) on the active list.
- **Bulk delete mode**: select symbols, **Remove selected**, or **Esc** to cancel.
- **Buy / Sell** buttons on each row (prompt for quantity → `portfolio-store`).

State is persisted with **Zustand** + `persist` (`store/watchlist-store.ts`): watchlists, active list, selected symbol, chart preset/style/indicator.

### Chart (`components/StockChart.tsx`)

- **TradingView Lightweight Charts** (`lightweight-charts` v5): **price** chart + **separate volume chart** below, **time scales synced** (zoom/pan stays aligned).
- **Timeframe presets** (`lib/chartPresets.ts`): e.g. `1m`, `3m`, `5m`, `15m`, `30m`, `1h`, `2h`, `4h`, `1d`, `1w`, `1mo`, `1y`, `all` — Yahoo interval + server-side aggregation/merging where needed.
- **Styles**: Candles, Bars, Line, Area, Baseline — **style changes swap the main series** without tearing down the whole chart; data is **cached in memory** per `symbol + preset` for instant style switches.
- **Polling**: chart data refetches about every **20s**; last bar may be **updated in place** when the bar time unchanged; volume scale stays independent.
- **Volume note**: Yahoo often returns **no per-bar volume** for **indices** (and some symbols) → histogram shows **0**; UI can show an explanatory note when no volume is reported.
- **Indicators** (dropdown next to Style): computed **locally** in `lib/chartIndicators.ts` (Lightweight Charts does **not** load TradingView’s proprietary indicator library):
  - **None**
  - **SMA (20)**, **EMA (20)**, **Bollinger (20, 2)** — drawn on the **price** chart.
  - **RSI (14)**, **MACD (12, 26, 9)** — **third** chart row, synced with price/volume.

### Theme

- **Light / dark** (`components/ThemeToggle.tsx`, `store/theme-store.ts`, `ThemeProvider.tsx`); `html` class `dark` applied for Tailwind `dark:` variants; default-on-load behavior is controlled in `app/layout.tsx` (inline script reading persisted theme).

### Portfolio (optional module)

- **`store/portfolio-store.ts`** + **`components/PortfolioPanel.tsx`** exist for a portfolio UI; the main page currently focuses on **watchlist + chart** (panel not mounted on `app/page.tsx`). Buy/Sell from watchlist rows still update the portfolio store.

---

## Tech stack

| Area        | Choice |
|------------|--------|
| Framework  | **Next.js 14** (App Router), **React 18**, **TypeScript** |
| Styling    | **Tailwind CSS** |
| Charts     | **lightweight-charts** v5 |
| Data       | **yahoo-finance2** (server routes only) |
| Client state | **Zustand** + persist (localStorage) |

---

## Project structure (high level)

```text
app/
  layout.tsx          # Root layout, fonts, theme bootstrap script, ThemeProvider
  page.tsx            # Single page: header, SearchBar, Watchlist, StockChart
  globals.css
  api/
    chart/route.ts    # OHLC for chart (preset, aggregation)
    quote/route.ts    # Batch quotes for watchlist
    search/route.ts   # Symbol search
components/
  SearchBar.tsx
  Watchlist.tsx
  StockChart.tsx
  ThemeToggle.tsx
  ThemeProvider.tsx
  PortfolioPanel.tsx
lib/
  chartPresets.ts     # Preset → Yahoo interval, period, post-process
  chartIndicators.ts  # SMA/EMA/BB/RSI/MACD math + labels
  chartTimeFormat.ts  # Crosshair / tick formatting
  bars.ts             # OHLC aggregation helpers
  yahoo.ts            # Singleton Yahoo Finance client
store/
  watchlist-store.ts  # Watchlists, chart UI prefs, persist v7
  theme-store.ts
  portfolio-store.ts
```

---

## API routes

| Route | Purpose |
|-------|---------|
| `GET /api/search?q=` | Search symbols (Yahoo) |
| `GET /api/quote?symbols=` | Comma-separated quotes for watchlist rows |
| `GET /api/chart?symbol=&preset=` | Candle JSON for chart + presets |

All run on the **server** (Route Handlers); no Yahoo keys in the browser.

---

## Environment variables

Copy `.env.example` → `.env` if you use **Marketstack** elsewhere (`lib/marketstack.ts`). **Yahoo** usage in this app goes through `yahoo-finance2` and does not require a key in `.env` for the default paths documented in their package.

**Do not commit** real `.env` files with secrets.

---

## Run locally

**Requirements:** Node **≥ 18.18** (see `package.json` `engines`).

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run build   # production build
npm run start   # run production server
npm run lint    # ESLint
```

---

## How it works (data flow)

1. User **searches** → `SearchBar` → `/api/search` → pick symbol → `addSymbol` → watchlist persisted.
2. **Selected symbol** drives `StockChart` → `/api/chart` returns candles; client maps to Lightweight Charts series + volume histogram.
3. **Watchlist** polls `/api/quote` on an interval for row prices/changes.
4. **Chart** polls `/api/chart` every ~20s; incremental updates when the last bar’s time matches.

---

## Important notes

- **Yahoo Finance** data is **unofficial** and may be delayed or incomplete; not investment advice.
- **TradingView** logo/attribution on charts comes from **Lightweight Charts** licensing, not the full TradingView product.
- **Indicators** are **implemented in this repo** (`lib/chartIndicators.ts`); they are not downloaded from TradingView’s cloud indicator catalog.

---

## Git / deploy

- Ensure `.env` and `node_modules` are **not** committed (use `.gitignore`).
- Add a remote when ready: `git remote add origin <url>` then `git push -u origin master` (or your default branch name).

---

## License / attribution

Use of Yahoo data and Lightweight Charts is subject to their respective terms. Keep chart attribution visible as required by Lightweight Charts.
