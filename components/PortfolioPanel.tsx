"use client";

import { useEffect, useMemo, useState } from "react";
import { usePortfolioStore } from "@/store/portfolio-store";

type QuoteRow = {
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  delayedMinutes: number | null;
};

function fmt(n: number): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function signFmt(n: number): string {
  const s = n >= 0 ? "+" : "";
  return `${s}${fmt(n)}`;
}

const tradeBtn =
  "rounded-md px-2.5 py-1 text-xs font-semibold shadow-sm ring-1 transition-colors";

export function PortfolioPanel() {
  const holdings = usePortfolioStore((s) => s.holdings);
  const buy = usePortfolioStore((s) => s.buy);
  const sell = usePortfolioStore((s) => s.sell);

  const symbols = useMemo(() => Object.keys(holdings).sort(), [holdings]);
  const [quotes, setQuotes] = useState<Record<string, QuoteRow>>({});
  const [loading, setLoading] = useState(false);

  const trade = (side: "buy" | "sell", symbol: string, price: number | null) => {
    if (price == null || !Number.isFinite(price) || price <= 0) return;
    const raw = window.prompt(`${side === "buy" ? "ADD (buy)" : "SELL"} ${symbol}\nQuantity:`, "1");
    if (!raw) return;
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) return;
    if (side === "buy") buy(symbol, qty, price);
    else sell(symbol, qty, price);
  };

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

  const rows = symbols.map((sym) => {
    const h = holdings[sym]!;
    const q = quotes[sym];
    const last = q?.price ?? null;
    const mv = last == null ? null : last * h.qty;
    const cost = h.avgPrice * h.qty;
    const pnl = last == null ? null : mv! - cost;
    const pnlPct = last == null ? null : (pnl! / cost) * 100;
    return { sym, h, q, last, mv, pnl, pnlPct };
  });

  const totals = rows.reduce(
    (acc, r) => {
      const cost = r.h.avgPrice * r.h.qty;
      acc.cost += cost;
      if (r.last != null) {
        acc.mv += r.last * r.h.qty;
      } else {
        acc.hasMissing = true;
      }
      return acc;
    },
    { cost: 0, mv: 0, hasMissing: false }
  );
  const totalPnl = totals.hasMissing ? null : totals.mv - totals.cost;
  const totalPnlPct =
    totalPnl == null || totals.cost <= 0 ? null : (totalPnl / totals.cost) * 100;

  return (
    <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50/80 p-3 dark:border-zinc-800 dark:bg-zinc-950/30">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-zinc-800 dark:text-zinc-300">Holdings</p>
        {loading && symbols.length > 0 && (
          <span className="text-xs text-zinc-500" aria-live="polite">
            Updating…
          </span>
        )}
      </div>

      {symbols.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-500">
          No holdings yet. Use Buy/Sell from the watchlist to create positions.
        </p>
      ) : (
        <>
          <div className="mt-2 grid grid-cols-3 gap-2 rounded-md border border-zinc-200 bg-white/80 p-2 text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
            <div>
              <div className="text-[10px] text-zinc-500">Cost</div>
              <div className="font-mono text-zinc-900 dark:text-zinc-200">{fmt(totals.cost)}</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">Market value</div>
              <div className="font-mono text-zinc-900 dark:text-zinc-200">
                {totals.hasMissing ? "—" : fmt(totals.mv)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">P/L</div>
              <div
                className={`font-mono ${
                  totalPnl == null
                    ? "text-zinc-900 dark:text-zinc-200"
                    : totalPnl >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                }`}
              >
                {totalPnl == null || totalPnlPct == null
                  ? "—"
                  : `${signFmt(totalPnl)} (${signFmt(totalPnlPct)}%)`}
              </div>
            </div>
          </div>

          <ul className="mt-2 space-y-1">
            {rows.map((r) => (
              <li key={r.sym}>
                <div className="group flex items-start gap-2 rounded-md px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-900/50">
                  <div className="min-w-0 flex-1">
                    <div className="flex w-full items-baseline justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {r.sym}
                      </span>
                      {r.last != null ? (
                        <span className="shrink-0 font-mono text-sm tabular-nums text-zinc-900 dark:text-zinc-200">
                          {fmt(r.last)}
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs text-zinc-500">—</span>
                      )}
                    </div>
                    {r.q?.name && (
                      <p className="truncate text-xs text-zinc-600 dark:text-zinc-500">{r.q.name}</p>
                    )}
                    <div className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                      Qty <span className="font-mono text-zinc-900 dark:text-zinc-200">{fmt(r.h.qty)}</span>{" "}
                      · Avg{" "}
                      <span className="font-mono text-zinc-900 dark:text-zinc-200">{fmt(r.h.avgPrice)}</span>
                    </div>
                    <div
                      className={`mt-0.5 text-[11px] ${
                        r.pnl != null && r.pnl >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {r.pnl == null || r.pnlPct == null
                        ? "—"
                        : `P/L ${signFmt(r.pnl)} (${signFmt(r.pnlPct)}%)`}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col gap-1 self-center">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => trade("buy", r.sym, r.last)}
                        className={`${tradeBtn} bg-emerald-600 text-white ring-emerald-700/30 hover:bg-emerald-500`}
                        title="Add shares (buy)"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => trade("sell", r.sym, r.last)}
                        className={`${tradeBtn} bg-red-600 text-white ring-red-700/30 hover:bg-red-500`}
                        title="Sell shares"
                      >
                        Sell
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
