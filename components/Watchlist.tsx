"use client";

import { useEffect, useMemo, useState } from "react";
import {
  MAX_SYMBOLS_PER_WATCHLIST,
  MAX_WATCHLISTS,
  useWatchlistStore,
} from "@/store/watchlist-store";
import { usePortfolioStore } from "@/store/portfolio-store";

const NO_SYMBOLS: string[] = [];

type QuoteRow = {
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  delayedMinutes: number | null;
};

export function Watchlist() {
  const watchlists = useWatchlistStore((s) => s.watchlists);
  const activeWatchlistId = useWatchlistStore((s) => s.activeWatchlistId);
  const setActiveWatchlist = useWatchlistStore((s) => s.setActiveWatchlist);
  const addWatchlist = useWatchlistStore((s) => s.addWatchlist);
  const removeWatchlist = useWatchlistStore((s) => s.removeWatchlist);
  const selected = useWatchlistStore((s) => s.selectedSymbol);
  const setSelected = useWatchlistStore((s) => s.setSelected);
  const removeSymbol = useWatchlistStore((s) => s.removeSymbol);
  const moveSymbol = useWatchlistStore((s) => s.moveSymbol);

  const buy = usePortfolioStore((s) => s.buy);
  const sell = usePortfolioStore((s) => s.sell);

  const activeBoard = useMemo(
    () => watchlists.find((w) => w.id === activeWatchlistId),
    [watchlists, activeWatchlistId]
  );
  const symbols = activeBoard?.symbols ?? NO_SYMBOLS;

  const [quotes, setQuotes] = useState<Record<string, QuoteRow>>({});
  const [loading, setLoading] = useState(false);
  const [deleteMode, setDeleteMode] = useState(false);
  const [selectedToDelete, setSelectedToDelete] = useState<Set<string>>(() => new Set());
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  useEffect(() => {
    if (symbols.length === 0) {
      setQuotes({});
      return;
    }

    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/quote?symbols=${encodeURIComponent(symbols.join(","))}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Quote failed");
        const map: Record<string, QuoteRow> = {};
        for (const q of data.quotes as QuoteRow[]) {
          map[q.symbol] = q;
        }
        if (!cancelled) setQuotes(map);
      } catch {
        if (!cancelled) setQuotes({});
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    const id = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [symbols]);

  useEffect(() => {
    setDeleteMode(false);
    setSelectedToDelete(new Set());
  }, [activeWatchlistId]);

  useEffect(() => {
    if (!deleteMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDeleteMode(false);
        setSelectedToDelete(new Set());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteMode]);

  const canAddList = watchlists.length < MAX_WATCHLISTS;
  const canDeleteList = watchlists.length > 1;
  const atSymbolCap = symbols.length >= MAX_SYMBOLS_PER_WATCHLIST;

  const trade = (side: "buy" | "sell", symbol: string, price: number | null) => {
    if (price == null || !Number.isFinite(price) || price <= 0) return;
    const raw = window.prompt(`${side.toUpperCase()} ${symbol}\nQuantity:`, "1");
    if (!raw) return;
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) return;
    if (side === "buy") buy(symbol, qty, price);
    else sell(symbol, qty, price);
  };

  const tradeBtn =
    "rounded-md px-2.5 py-1 text-xs font-semibold shadow-sm ring-1 transition-colors";

  const toggleSelectForDelete = (sym: string) => {
    setSelectedToDelete((prev) => {
      const next = new Set(prev);
      if (next.has(sym)) next.delete(sym);
      else next.add(sym);
      return next;
    });
  };

  const removeSelectedSymbols = () => {
    if (selectedToDelete.size === 0) return;
    if (
      !confirm(
        `Remove ${selectedToDelete.size} symbol${selectedToDelete.size === 1 ? "" : "s"} from this watchlist?`
      )
    ) {
      return;
    }
    Array.from(selectedToDelete).forEach((s) => {
      removeSymbol(s);
    });
    setSelectedToDelete(new Set());
    setDeleteMode(false);
  };

  const exitDeleteMode = () => {
    setDeleteMode(false);
    setSelectedToDelete(new Set());
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white/90 p-5 shadow-sm backdrop-blur-sm dark:border-zinc-700 dark:bg-zinc-900/50">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
            Watchlists
          </h2>
          {loading && symbols.length > 0 && (
            <span className="text-xs text-zinc-500" aria-live="polite">
              Updating…
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label
              htmlFor="watchlist-select"
              className="shrink-0 text-xs font-medium text-zinc-600 dark:text-zinc-500"
            >
              List
            </label>
            <div className="relative min-w-[200px] max-w-[336px] flex-1">
              <select
                id="watchlist-select"
                value={activeWatchlistId}
                onChange={(e) => setActiveWatchlist(e.target.value)}
                className="w-full appearance-none rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-9 text-sm font-semibold text-zinc-900 shadow-sm transition-colors focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
                aria-label="Select watchlist"
              >
                {watchlists.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-zinc-500 dark:text-zinc-400">
                ▾
              </span>
            </div>

            {canAddList && (
              <button
                type="button"
                onClick={() => addWatchlist()}
                className="rounded-lg border border-dashed border-zinc-400 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-600 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-zinc-100"
              >
                + New ({watchlists.length}/{MAX_WATCHLISTS})
              </button>
            )}
          </div>

          {canDeleteList && (
            <button
              type="button"
              onClick={() => {
                if (!activeBoard) return;
                if (
                  confirm(
                    `Delete “${activeBoard.name}” and all its symbols?\\n\\nThis cannot be undone.`
                  )
                ) {
                  removeWatchlist(activeBoard.id);
                }
              }}
              className="whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 shadow-sm transition-colors hover:bg-red-100 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/60"
              title="Delete current watchlist"
            >
              Delete
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <p className="text-xs text-zinc-600 dark:text-zinc-500">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">
              {activeBoard?.name ?? "Watchlist"}
            </span>{" "}
            · {symbols.length}/{MAX_SYMBOLS_PER_WATCHLIST} symbols
            {atSymbolCap && (
              <span className="ml-1 text-amber-600 dark:text-amber-500/90">(full)</span>
            )}
          </p>
          {symbols.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {deleteMode ? (
                <>
                  <button
                    type="button"
                    onClick={removeSelectedSymbols}
                    disabled={selectedToDelete.size === 0}
                    className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Remove selected
                  </button>
                  <button
                    type="button"
                    onClick={exitDeleteMode}
                    className="rounded-lg bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
                  >
                    Done
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setDeleteMode(true)}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-900 shadow-sm hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {symbols.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-500">
          This list is empty. Search above and add symbols (up to {MAX_SYMBOLS_PER_WATCHLIST}{" "}
          per list). Click a row to open its chart.
        </p>
      ) : (
        <ul className="mt-3 space-y-1">
          {symbols.map((sym) => {
            const q = quotes[sym];
            const active = selected === sym;
            const price = q?.price;
            const ch = q?.change;
            const pct = q?.changePercent;
            return (
              <li key={sym}>
                <div
                  onDragOver={(e) => {
                    if (deleteMode || !dragging || dragging === sym) return;
                    e.preventDefault();
                    setDragOver(sym);
                  }}
                  onDragLeave={() => {
                    if (dragOver === sym) setDragOver(null);
                  }}
                  onDrop={(e) => {
                    if (deleteMode) return;
                    e.preventDefault();
                    const drag = (e.dataTransfer.getData("text/watchlist-symbol") || "").trim();
                    if (!drag) return;
                    moveSymbol(drag, sym);
                    setDragOver(null);
                    setDragging(null);
                  }}
                  className={`group flex items-start gap-2 rounded-lg px-2 py-2 transition-colors ${
                    active
                      ? "bg-sky-100 ring-1 ring-sky-400 dark:bg-sky-950/60 dark:ring-sky-600/50"
                      : "hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                  } ${
                    dragOver === sym
                      ? "ring-2 ring-sky-500/70 dark:ring-sky-400/60"
                      : ""
                  }`}
                >
                  {/* Drag handle (disabled in delete mode) */}
                  <div
                    className={`mt-0.5 select-none rounded-md px-1.5 py-1 text-zinc-400 ${
                      deleteMode
                        ? "cursor-not-allowed opacity-40"
                        : "cursor-grab active:cursor-grabbing hover:text-zinc-600 dark:hover:text-zinc-200"
                    }`}
                    title={deleteMode ? "Drag disabled in delete mode" : "Drag to reorder"}
                    draggable={!deleteMode}
                    onDragStart={(e) => {
                      if (deleteMode) return;
                      setDragging(sym);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/watchlist-symbol", sym);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setDragOver(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    ⋮⋮
                  </div>
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!deleteMode) setSelected(sym);
                      }}
                      className={`min-w-0 flex-1 text-left ${deleteMode ? "cursor-default" : ""}`}
                    >
                      <div className="flex w-full items-baseline justify-between gap-3">
                        <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {sym}
                        </span>
                        {price != null ? (
                          <span className="shrink-0 font-mono text-sm tabular-nums text-zinc-900 dark:text-zinc-200">
                            {price.toFixed(2)}
                          </span>
                        ) : (
                          <span className="shrink-0 text-xs text-zinc-500">—</span>
                        )}
                      </div>
                      {q?.name && (
                        <p className="truncate text-xs text-zinc-600 dark:text-zinc-500">{q.name}</p>
                      )}
                      {ch != null && pct != null && (
                        <p
                          className={`text-xs ${
                            ch >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {ch >= 0 ? "+" : ""}
                          {ch.toFixed(2)} ({pct >= 0 ? "+" : ""}
                          {pct.toFixed(2)}%)
                        </p>
                      )}
                    </button>

                    <div
                      className="flex h-[30px] shrink-0 items-center justify-end self-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {deleteMode ? (
                        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-600 dark:bg-zinc-900">
                          <input
                            type="checkbox"
                            checked={selectedToDelete.has(sym)}
                            onChange={() => toggleSelectForDelete(sym)}
                            className="h-4 w-4 rounded border-zinc-400 text-sky-600 focus:ring-sky-500 dark:border-zinc-500 dark:bg-zinc-800"
                          />
                          <span className="text-[11px] text-zinc-600 dark:text-zinc-400">Select</span>
                        </label>
                      ) : (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => trade("buy", sym, price ?? null)}
                            className={`${tradeBtn} bg-emerald-600 text-white ring-emerald-700/30 hover:bg-emerald-500`}
                          >
                            Buy
                          </button>
                          <button
                            type="button"
                            onClick={() => trade("sell", sym, price ?? null)}
                            className={`${tradeBtn} bg-red-600 text-white ring-red-700/30 hover:bg-red-500`}
                          >
                            Sell
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {deleteMode && symbols.length > 0 && (
        <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-500">
          Select symbols, then <strong className="text-zinc-700 dark:text-zinc-300">Remove selected</strong>, or press Esc to cancel.
        </p>
      )}

      <p className="mt-3 text-[10px] leading-relaxed text-zinc-500 dark:text-zinc-600">
        Quotes may be delayed (see exchange). Not investment advice.
      </p>
    </div>
  );
}
