import type { OhlcBar } from "./bars";
import { aggregateOhlc, aggregateOhlcByCalendarYear } from "./bars";

/** Yahoo Finance `chart()` interval values (yahoo-finance2). */
export type YahooChartInterval =
  | "1m"
  | "2m"
  | "5m"
  | "15m"
  | "30m"
  | "60m"
  | "90m"
  | "1h"
  | "1d"
  | "5d"
  | "1wk"
  | "1mo"
  | "3mo";

export const CHART_PRESETS = [
  "1m",
  "3m",
  "5m",
  "15m",
  "30m",
  "1h",
  "2h",
  "4h",
  "1d",
  "1w",
  "1mo",
  "1y",
  "all",
] as const;

export type ChartPreset = (typeof CHART_PRESETS)[number];

/** Intraday: Lightweight Charts uses UNIX seconds. Daily+: `YYYY-MM-DD` strings. */
export const CHART_PRESETS_INTRADAY: ChartPreset[] = [
  "1m",
  "3m",
  "5m",
  "15m",
  "30m",
  "1h",
  "2h",
  "4h",
];

export const CHART_PRESETS_DAILY_PLUS: ChartPreset[] = ["1d", "1w", "1mo", "1y", "all"];

/** UNIX-second presets (intraday) — default view shows last N bars; older history is still loaded for panning. */
export function isIntradayPreset(p: ChartPreset): boolean {
  return (CHART_PRESETS_INTRADAY as readonly string[]).includes(p);
}

/**
 * How many bars to show on first load for intraday presets so candles stay readable.
 * Full history remains in the series — pan left to see it. Daily+ presets use fitContent instead.
 */
export function defaultVisibleLogicalBarCount(preset: ChartPreset): number {
  switch (preset) {
    case "1m":
      return 280;
    case "3m":
      return 200;
    case "5m":
      return 160;
    case "15m":
      return 120;
    case "30m":
      return 90;
    case "1h":
      return 80;
    case "2h":
      return 64;
    case "4h":
      return 48;
    default:
      return 120;
  }
}

export function isChartPreset(s: string): s is ChartPreset {
  return (CHART_PRESETS as readonly string[]).includes(s);
}

/** Maps API / UI param → canonical preset (interval codes + common aliases). */
export function normalizePresetParam(raw: string): ChartPreset | null {
  const t = raw.trim();
  if (isChartPreset(t)) return t;
  const u = t.toUpperCase();
  const lower = t.toLowerCase();

  if (lower === "all") return "all";
  if (lower === "2m" || lower === "10m") return "5m";

  const aliases: Record<string, ChartPreset> = {
    "60": "1h",
    "60M": "1h",
    "1H": "1h",
    "2H": "2h",
    "4H": "4h",
    D: "1d",
    "1D": "1d",
    W: "1w",
    "1W": "1w",
    M: "1mo",
    "1M": "1mo",
    Y: "1y",
    "1Y": "1y",
  };

  if (aliases[u] !== undefined) return aliases[u]!;
  if (aliases[t] !== undefined) return aliases[t]!;

  for (const p of CHART_PRESETS) {
    if (lower === p.toLowerCase()) return p;
  }
  return null;
}

export type TimeFormat = "unix" | "business-day";

export type PresetPlan = {
  period1: Date;
  period2: Date;
  yahoo: YahooChartInterval;
  aggregateSec: number;
  mergeCount: number;
  timeFormat: TimeFormat;
  /** After 1m merge / hourly merge: roll monthly bars into calendar years (preset `1y`). */
  yearlyFromMonthly: boolean;
  /** If true, API should expand `period1` to the symbol's first trading day. */
  allRange: boolean;
};

function daysAgo(period2: Date, n: number): Date {
  return new Date(period2.getTime() - n * 86400000);
}

function yearsAgo(period2: Date, n: number): Date {
  const d = new Date(period2);
  d.setUTCFullYear(d.getUTCFullYear() - n);
  return d;
}

/** Maps UI preset → Yahoo request + post-processing. */
export function resolvePreset(preset: ChartPreset, period2 = new Date()): PresetPlan {
  switch (preset) {
    case "1m":
      return {
        // Yahoo allows ~30d of 1m for many symbols — fetch more history; chart defaults to last N bars.
        period1: daysAgo(period2, 30),
        period2,
        yahoo: "1m",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "unix",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "3m":
      return {
        period1: daysAgo(period2, 7),
        period2,
        yahoo: "1m",
        aggregateSec: 180,
        mergeCount: 1,
        timeFormat: "unix",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "5m":
      return {
        period1: daysAgo(period2, 30),
        period2,
        yahoo: "5m",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "unix",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "15m":
      return {
        period1: daysAgo(period2, 60),
        period2,
        yahoo: "15m",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "unix",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "30m":
      return {
        period1: daysAgo(period2, 120),
        period2,
        yahoo: "30m",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "unix",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "1h":
      return {
        period1: yearsAgo(period2, 2),
        period2,
        yahoo: "1h",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "unix",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "2h":
      return {
        period1: yearsAgo(period2, 2),
        period2,
        yahoo: "1h",
        aggregateSec: 0,
        mergeCount: 2,
        timeFormat: "unix",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "4h":
      return {
        period1: yearsAgo(period2, 3),
        period2,
        yahoo: "1h",
        aggregateSec: 0,
        mergeCount: 4,
        timeFormat: "unix",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "1d":
      return {
        period1: yearsAgo(period2, 10),
        period2,
        yahoo: "1d",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "business-day",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "1w":
      return {
        period1: yearsAgo(period2, 20),
        period2,
        yahoo: "1wk",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "business-day",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "1mo":
      return {
        period1: yearsAgo(period2, 35),
        period2,
        yahoo: "1mo",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "business-day",
        yearlyFromMonthly: false,
        allRange: false,
      };
    case "1y":
      return {
        period1: yearsAgo(period2, 50),
        period2,
        yahoo: "1mo",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "business-day",
        yearlyFromMonthly: true,
        allRange: false,
      };
    case "all":
      return {
        // API will replace this with the symbol’s first trading day (meta.firstTradeDate) when possible.
        period1: yearsAgo(period2, 80),
        period2,
        yahoo: "1mo",
        aggregateSec: 0,
        mergeCount: 1,
        timeFormat: "business-day",
        yearlyFromMonthly: true,
        allRange: true,
      };
  }
}

/** Merge each consecutive group of `n` bars into one OHLC (e.g. 4h from four 1h bars). */
export function aggregateBarsByCount(bars: OhlcBar[], n: number): OhlcBar[] {
  if (n <= 1 || bars.length === 0) return bars;
  const sorted = [...bars].sort((a, b) => a.time - b.time);
  const out: OhlcBar[] = [];
  for (let i = 0; i < sorted.length; i += n) {
    const chunk = sorted.slice(i, i + n);
    const first = chunk[0]!;
    const last = chunk[chunk.length - 1]!;
    let high = first.high;
    let low = first.low;
    let volume = 0;
    for (const c of chunk) {
      high = Math.max(high, c.high);
      low = Math.min(low, c.low);
      volume += c.volume ?? 0;
    }
    out.push({
      time: first.time,
      open: first.open,
      high,
      low,
      close: last.close,
      volume: volume || null,
    });
  }
  return out;
}

export function applyPresetPostProcess(
  candles: OhlcBar[],
  plan: PresetPlan
): OhlcBar[] {
  let out = candles;
  if (plan.aggregateSec > 0) {
    out = aggregateOhlc(out, plan.aggregateSec);
  }
  if (plan.mergeCount > 1) {
    out = aggregateBarsByCount(out, plan.mergeCount);
  }
  if (plan.yearlyFromMonthly) {
    out = aggregateOhlcByCalendarYear(out);
  }
  return out;
}

/** UNIX seconds → `YYYY-MM-DD` (UTC) for Lightweight Charts business-day series. */
export function unixToBusinessDayString(unixSec: number): string {
  return new Date(unixSec * 1000).toISOString().slice(0, 10);
}

export type CandleJson = {
  time: number | string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number | null;
};

export function candlesToClientFormat(
  bars: OhlcBar[],
  timeFormat: TimeFormat
): CandleJson[] {
  if (timeFormat === "unix") {
    return bars.map((b) => ({
      time: b.time,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volume ?? null,
    }));
  }
  return bars.map((b) => ({
    time: unixToBusinessDayString(b.time),
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volume ?? null,
  }));
}
