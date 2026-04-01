"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Holding = {
  symbol: string;
  qty: number;
  avgPrice: number; // weighted average entry
};

type PortfolioState = {
  holdings: Record<string, Holding>;
  buy: (symbol: string, qty: number, price: number) => void;
  sell: (symbol: string, qty: number, price: number) => void;
  clearSymbol: (symbol: string) => void;
};

function normSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

export const usePortfolioStore = create<PortfolioState>()(
  persist(
    (set, get) => ({
      holdings: {},

      buy: (symbol, qty, price) => {
        const s = normSymbol(symbol);
        if (!s) return;
        if (!Number.isFinite(qty) || qty <= 0) return;
        if (!Number.isFinite(price) || price <= 0) return;

        const { holdings } = get();
        const cur = holdings[s];
        if (!cur) {
          set({
            holdings: {
              ...holdings,
              [s]: { symbol: s, qty, avgPrice: price },
            },
          });
          return;
        }
        const newQty = cur.qty + qty;
        const newAvg = (cur.avgPrice * cur.qty + price * qty) / newQty;
        set({
          holdings: {
            ...holdings,
            [s]: { symbol: s, qty: newQty, avgPrice: newAvg },
          },
        });
      },

      sell: (symbol, qty, _price) => {
        const s = normSymbol(symbol);
        if (!s) return;
        if (!Number.isFinite(qty) || qty <= 0) return;

        const { holdings } = get();
        const cur = holdings[s];
        if (!cur) return;
        const newQty = cur.qty - qty;
        if (newQty > 0) {
          set({
            holdings: {
              ...holdings,
              [s]: { ...cur, qty: newQty },
            },
          });
        } else {
          const { [s]: _drop, ...rest } = holdings;
          set({ holdings: rest });
        }
      },

      clearSymbol: (symbol) => {
        const s = normSymbol(symbol);
        if (!s) return;
        const { holdings } = get();
        if (!holdings[s]) return;
        const { [s]: _drop, ...rest } = holdings;
        set({ holdings: rest });
      },
    }),
    {
      name: "stock-dashboard-portfolio",
      version: 1,
      partialize: (state) => ({ holdings: state.holdings }),
    }
  )
);

