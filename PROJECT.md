# Project overview — how everything works

This document complements **README.md** with a **walkthrough** of behavior and how the pieces connect.

---

## User journey (end-to-end)

1. **Open the app** (`app/page.tsx`): header with title, **SearchBar**, theme toggle; main grid with **Watchlist** (left on large screens) and **StockChart** (right).

2. **Search**  
   - Type in the search input → after a short debounce, the client calls `GET /api/search?q=...`.  
   - Results render in a dropdown.  
   - **Click a row**: if the symbol is **not** in the active watchlist, it is **added** (`watchlist-store` → `addSymbol`) and the list persists to **localStorage**.  
   - If it **is** already in the list, you see **“Already in this watchlist”** and an **Already added** badge (no duplicate row).

3. **Watchlist**  
   - **Dropdown “List”** switches between up to **10** watchlists; **+ New** creates another; **Delete list** removes the current list (if more than one exists).  
   - **Click a symbol row** (outside delete mode) → that symbol becomes **selected** → **StockChart** loads it.  
   - **Drag** the `⋮⋮` handle to reorder symbols (`moveSymbol` in the store).  
   - **Delete** enters selection mode; **Remove selected** bulk-removes.  
   - **Buy / Sell** opens a browser prompt for quantity and updates **`portfolio-store`** (positions are separate from the watchlist).

4. **Quotes**  
   - `Watchlist.tsx` polls `GET /api/quote?symbols=...` on an interval so prices and % change update without reloading the page.

5. **Chart**  
   - **Timeframe** changes `chartPreset` (persisted) → refetch from `GET /api/chart?symbol=&preset=`.  
   - **Style** (candles, bars, line, etc.) swaps the **main series** on the existing price chart; data is reused from an **in-memory cache** keyed by `symbol|preset` when possible.  
   - **Indicator** adds overlays (SMA/EMA/BB) or a **third** synced chart (RSI/MACD); values are **computed in the browser** from the same candle array (`lib/chartIndicators.ts`).  
   - **Volume** is a **second** chart under the price chart; **time scales stay in sync** when you zoom or pan.  
   - **Auto-refresh** ~every 20s; the last candle may **update** instead of full `setData` when the bar time is unchanged.

---

## Server vs client

| Location | Responsibility |
|----------|----------------|
| **Route Handlers** (`app/api/*`) | Talk to Yahoo via `yahoo-finance2`; return JSON. No secrets exposed to the browser for Yahoo. |
| **Zustand stores** | Watchlist, theme, chart UI options, portfolio; watchlist/theme persisted. |
| **React components** | UI, fetching client APIs, driving Lightweight Charts. |

---

## Chart pipeline (server)

1. `app/api/chart/route.ts` resolves **preset** → `lib/chartPresets.ts` (`resolvePreset`, Yahoo interval, date range).  
2. Fetches `yf.chart(..., { return: "array" })`.  
3. Builds `OhlcBar[]` with optional `volume`.  
4. `applyPresetPostProcess` may aggregate bars (e.g. merge 1h → 4h).  
5. `sanitizeAndSortCandles` cleans order/dupes.  
6. `candlesToClientFormat` emits **UNIX seconds** (intraday) or **business-day strings** (daily+).  
7. Client maps JSON → Lightweight Charts `Candlestick`/`Bar`/line types + volume histogram.

---

## Chart pipeline (client optimizations)

- **Cache** after each successful fetch: `mapped`, `line`, `volume`, `hasReportedVolume`.  
- **Style-only change**: remove/add main series, `setData` from cache — **no** refetch.  
- **Poll**: prefer `series.update()` on the last bar when times match; else full `setData`.  
- **`timeScaleFitKeyRef`**: initial visible range / fit runs once per `symbol:preset`, not on every style toggle.

---

## Persistence (localStorage)

Zustand `persist` name: **`stock-dashboard-watchlist`** (version **7** includes `chartIndicator` and chart style/preset migration). Theme uses **`stock-dashboard-theme`** (see `theme-store` / layout script).

---

## Files to read first (for contributors)

1. `app/page.tsx` — composition  
2. `store/watchlist-store.ts` — data model + limits  
3. `components/StockChart.tsx` — dual charts + indicators wiring  
4. `lib/chartPresets.ts` — what each timeframe means for Yahoo  
5. `lib/chartIndicators.ts` — indicator definitions  

---

## Known limitations

- **Index / benchmark** symbols often have **no volume** from Yahoo → flat volume chart; UI explains when detected.  
- **Indicators** are simplified, standard formulas — not guaranteed to match every broker’s exact defaults.  
- **Portfolio** UI component exists but is **not** mounted on the home page; only store + watchlist trade buttons.

For setup, scripts, and stack table, see **README.md**.
