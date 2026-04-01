"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAX_SYMBOLS_PER_WATCHLIST,
  useWatchlistStore,
} from "@/store/watchlist-store";

type SearchHit = { symbol: string; name: string; exchange?: string };

export function SearchBar() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const addSymbol = useWatchlistStore((s) => s.addSymbol);
  const symbols = useWatchlistStore((s) => {
    const w = s.watchlists.find((x) => x.id === s.activeWatchlistId);
    return w?.symbols ?? [];
  });
  const listFull = symbols.length >= MAX_SYMBOLS_PER_WATCHLIST;

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const runSearch = useCallback(async (term: string) => {
    if (!term.trim()) {
      setHits([]);
      return;
    }
    setLoading(true);
    setErr(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(term.trim())}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Search failed");
      setHits(data.quotes ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Search failed");
      setHits([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim().length >= 1) void runSearch(q);
      else setHits([]);
    }, 280);
    return () => clearTimeout(t);
  }, [q, runSearch]);

  return (
    <div ref={wrapRef} className="relative w-full max-w-6xl">
      <label className="sr-only" htmlFor="stock-search">
        Search stocks
      </label>
      <input
        id="stock-search"
        type="search"
        autoComplete="off"
        placeholder="Search name or ticker (e.g. AAPL, Microsoft)"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setNotice(null);
        }}
        onFocus={() => setOpen(true)}
        className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
      />
      {err && (
        <p className="mt-1 text-xs text-red-600 dark:text-red-400" role="alert">
          {err}
        </p>
      )}
      {notice && !err && (
        <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400" aria-live="polite">
          {notice}
        </p>
      )}
      {open && (hits.length > 0 || loading) && (
        <ul
          className="absolute z-50 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-zinc-600 dark:bg-zinc-900"
          role="listbox"
        >
          {loading && (
            <li className="px-3 py-2 text-sm text-zinc-500 dark:text-zinc-400">Searching…</li>
          )}
          {!loading &&
            hits.map((h) => {
              const added = symbols.includes(h.symbol.toUpperCase());
              const disabledAdd = listFull && !added;
              return (
                <li
                  key={h.symbol}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-zinc-800"
                >
                  <button
                    type="button"
                    disabled={disabledAdd}
                    className={`min-w-0 flex-1 text-left ${
                      disabledAdd ? "cursor-not-allowed opacity-50" : ""
                    }`}
                    title={
                      disabledAdd
                        ? `This watchlist is full (${MAX_SYMBOLS_PER_WATCHLIST} symbols)`
                        : undefined
                    }
                    onClick={() => {
                      if (disabledAdd) return;
                      if (added) {
                        setNotice(`“${h.symbol.toUpperCase()}” is already in this watchlist.`);
                        return;
                      }
                      addSymbol(h.symbol);
                      setNotice(`Added “${h.symbol.toUpperCase()}” to this watchlist.`);
                      setQ("");
                      setOpen(false);
                    }}
                  >
                    <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                      {h.symbol}
                    </span>
                    <span className="ml-2 truncate text-slate-700 dark:text-zinc-300">{h.name}</span>
                    {h.exchange && (
                      <span className="ml-2 text-xs text-slate-500 dark:text-zinc-500">
                        {h.exchange}
                      </span>
                    )}
                  </button>
                  {added && (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                      Already added
                    </span>
                  )}
                  {!added && listFull && (
                    <span className="shrink-0 text-xs text-amber-600 dark:text-amber-500/90">
                      List full
                    </span>
                  )}
                </li>
              );
            })}
        </ul>
      )}
    </div>
  );
}
