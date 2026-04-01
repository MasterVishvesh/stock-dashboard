"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  isChartPreset,
  normalizePresetParam,
  type ChartPreset,
} from "@/lib/chartPresets";
import {
  DEFAULT_CHART_INDICATOR,
  isChartIndicatorId,
  type ChartIndicatorId,
} from "@/lib/chartIndicators";

export type ChartStyle = "candles" | "bars" | "line" | "area" | "baseline";

export const MAX_WATCHLISTS = 10;
export const MAX_SYMBOLS_PER_WATCHLIST = 20;

const DEFAULT_WL_ID = "wl-default-1";

export type WatchlistBoard = {
  id: string;
  name: string;
  symbols: string[];
};

function newListId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `wl-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

type WatchlistState = {
  watchlists: WatchlistBoard[];
  activeWatchlistId: string;
  selectedSymbol: string | null;
  chartPreset: ChartPreset;
  chartStyle: ChartStyle;
  chartIndicator: ChartIndicatorId;
  setActiveWatchlist: (id: string) => void;
  addWatchlist: () => void;
  removeWatchlist: (id: string) => void;
  addSymbol: (symbol: string) => void;
  removeSymbol: (symbol: string) => void;
  moveSymbol: (dragSymbol: string, dropSymbol: string) => void;
  setSelected: (symbol: string | null) => void;
  setChartPreset: (v: ChartPreset) => void;
  setChartStyle: (v: ChartStyle) => void;
  setChartIndicator: (v: ChartIndicatorId) => void;
};

function ensureActiveList(
  lists: WatchlistBoard[],
  activeId: string
): { lists: WatchlistBoard[]; activeId: string } {
  if (lists.length === 0) {
    return {
      lists: [{ id: DEFAULT_WL_ID, name: "Watchlist 1", symbols: [] }],
      activeId: DEFAULT_WL_ID,
    };
  }
  if (lists.some((w) => w.id === activeId)) {
    return { lists, activeId };
  }
  return { lists, activeId: lists[0]!.id };
}

function isWatchlistBoardArray(v: unknown): v is WatchlistBoard[] {
  if (!Array.isArray(v)) return false;
  if (v.length === 0) return true;
  return v.every(
    (x) =>
      x &&
      typeof x === "object" &&
      typeof (x as WatchlistBoard).id === "string" &&
      typeof (x as WatchlistBoard).name === "string" &&
      Array.isArray((x as WatchlistBoard).symbols)
  );
}

export const useWatchlistStore = create<WatchlistState>()(
  persist(
    (set, get) => ({
      watchlists: [{ id: DEFAULT_WL_ID, name: "Watchlist 1", symbols: [] }],
      activeWatchlistId: DEFAULT_WL_ID,
      selectedSymbol: null,
      chartPreset: "5m",
      chartStyle: "candles",
      chartIndicator: DEFAULT_CHART_INDICATOR,

      setActiveWatchlist: (id) => {
        const { watchlists, selectedSymbol } = get();
        if (!watchlists.some((w) => w.id === id)) return;
        const next = watchlists.find((w) => w.id === id);
        const sel =
          selectedSymbol && next?.symbols.includes(selectedSymbol)
            ? selectedSymbol
            : (next?.symbols[0] ?? null);
        set({ activeWatchlistId: id, selectedSymbol: sel });
      },

      addWatchlist: () => {
        const { watchlists } = get();
        if (watchlists.length >= MAX_WATCHLISTS) return;
        const id = newListId();
        const name = `Watchlist ${watchlists.length + 1}`;
        set({
          watchlists: [...watchlists, { id, name, symbols: [] }],
          activeWatchlistId: id,
          selectedSymbol: null,
        });
      },

      removeWatchlist: (listId) => {
        const { watchlists, activeWatchlistId, selectedSymbol } = get();
        if (watchlists.length <= 1) return;
        const next = watchlists.filter((w) => w.id !== listId);
        let active = activeWatchlistId;
        if (active === listId) {
          active = next[0]!.id;
        }
        const board = next.find((w) => w.id === active);
        const sel =
          selectedSymbol && board?.symbols.includes(selectedSymbol)
            ? selectedSymbol
            : (board?.symbols[0] ?? null);
        set({
          watchlists: next,
          activeWatchlistId: active,
          selectedSymbol: sel,
        });
      },

      addSymbol: (symbol) => {
        const s = symbol.trim().toUpperCase();
        if (!s) return;
        const { watchlists, activeWatchlistId } = get();
        const idx = watchlists.findIndex((w) => w.id === activeWatchlistId);
        if (idx < 0) return;
        const board = watchlists[idx]!;
        if (board.symbols.includes(s)) return;
        if (board.symbols.length >= MAX_SYMBOLS_PER_WATCHLIST) return;
        const nextLists = watchlists.map((w) =>
          w.id === activeWatchlistId
            ? { ...w, symbols: [...w.symbols, s] }
            : w
        );
        set({ watchlists: nextLists, selectedSymbol: s });
      },

      removeSymbol: (symbol) => {
        const s = symbol.trim().toUpperCase();
        const { watchlists, activeWatchlistId, selectedSymbol } = get();
        const nextLists = watchlists.map((w) =>
          w.id === activeWatchlistId
            ? { ...w, symbols: w.symbols.filter((x) => x !== s) }
            : w
        );
        const board = nextLists.find((x) => x.id === activeWatchlistId);
        const selected =
          selectedSymbol === s ? (board?.symbols[0] ?? null) : selectedSymbol;
        set({ watchlists: nextLists, selectedSymbol: selected });
      },

      moveSymbol: (dragSymbol, dropSymbol) => {
        const drag = dragSymbol.trim().toUpperCase();
        const drop = dropSymbol.trim().toUpperCase();
        if (!drag || !drop || drag === drop) return;
        const { watchlists, activeWatchlistId, selectedSymbol } = get();
        const board = watchlists.find((w) => w.id === activeWatchlistId);
        if (!board) return;
        const from = board.symbols.indexOf(drag);
        const to = board.symbols.indexOf(drop);
        if (from < 0 || to < 0) return;

        const next = board.symbols.slice();
        next.splice(from, 1);
        const insertAt = from < to ? to - 1 : to;
        next.splice(insertAt, 0, drag);

        set({
          watchlists: watchlists.map((w) =>
            w.id === activeWatchlistId ? { ...w, symbols: next } : w
          ),
          selectedSymbol,
        });
      },

      setSelected: (symbol) => set({ selectedSymbol: symbol }),
      setChartPreset: (v) => set({ chartPreset: v }),
      setChartStyle: (v) => set({ chartStyle: v }),
      setChartIndicator: (v) => set({ chartIndicator: v }),
    }),
    {
      name: "stock-dashboard-watchlist",
      version: 7,
      partialize: (state) => ({
        watchlists: state.watchlists,
        activeWatchlistId: state.activeWatchlistId,
        selectedSymbol: state.selectedSymbol,
        chartPreset: state.chartPreset,
        chartStyle: state.chartStyle,
        chartIndicator: state.chartIndicator,
      }),
      migrate: (persisted: unknown) => {
        const p = persisted as Record<string, unknown>;
        const selectedSymbol =
          typeof p.selectedSymbol === "string" ? p.selectedSymbol : null;
        const raw = p.chartPreset;
        let chartPreset: ChartPreset = "5m";
        if (typeof raw === "string") {
          const normalized = normalizePresetParam(raw);
          if (normalized) chartPreset = normalized;
          else if (isChartPreset(raw)) chartPreset = raw;
        }
        const rawStyle = p.chartStyle;
        const chartStyle: ChartStyle =
          rawStyle === "candles" ||
          rawStyle === "bars" ||
          rawStyle === "line" ||
          rawStyle === "area" ||
          rawStyle === "baseline"
            ? rawStyle
            : "candles";

        const chartIndicator: ChartIndicatorId = isChartIndicatorId(p.chartIndicator)
          ? p.chartIndicator
          : DEFAULT_CHART_INDICATOR;

        if (isWatchlistBoardArray(p.watchlists)) {
          const watchlists = p.watchlists as WatchlistBoard[];
          const activeWatchlistId =
            typeof p.activeWatchlistId === "string" ? p.activeWatchlistId : "";
          const ensured = ensureActiveList(watchlists, activeWatchlistId);
          return {
            watchlists: ensured.lists,
            activeWatchlistId: ensured.activeId,
            selectedSymbol,
            chartPreset,
            chartStyle,
            chartIndicator,
          };
        }

        const symbols = Array.isArray(p.symbols) ? (p.symbols as string[]) : [];
        const id = newListId();
        return {
          watchlists: [{ id, name: "Watchlist 1", symbols }],
          activeWatchlistId: id,
          selectedSymbol,
          chartPreset,
          chartStyle,
          chartIndicator,
        };
      },
    }
  )
);
