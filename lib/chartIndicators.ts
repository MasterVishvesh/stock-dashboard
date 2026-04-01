import type { CandlestickData, HistogramData, LineData, Time } from "lightweight-charts";

/**
 * Indicators are computed in-app. TradingView’s open-source **Lightweight Charts** library does not ship
 * with or fetch TradingView’s proprietary indicator catalog — we define standard formulas here.
 */
export const CHART_INDICATORS = [
  "none",
  "sma20",
  "ema20",
  "bb20",
  "rsi14",
  "macd",
] as const;

export type ChartIndicatorId = (typeof CHART_INDICATORS)[number];

export const DEFAULT_CHART_INDICATOR: ChartIndicatorId = "none";

export const CHART_INDICATOR_LABELS: Record<ChartIndicatorId, string> = {
  none: "None",
  sma20: "SMA (20)",
  ema20: "EMA (20)",
  bb20: "Bollinger (20, 2)",
  rsi14: "RSI (14)",
  macd: "MACD (12, 26, 9)",
};

export function isChartIndicatorId(v: unknown): v is ChartIndicatorId {
  return (
    typeof v === "string" && (CHART_INDICATORS as readonly string[]).includes(v)
  );
}

export function isSubPaneIndicator(id: ChartIndicatorId): boolean {
  return id === "rsi14" || id === "macd";
}

export function isOverlayIndicator(id: ChartIndicatorId): boolean {
  return id === "sma20" || id === "ema20" || id === "bb20";
}

function candleTimes(c: CandlestickData<Time>[]): Time[] {
  return c.map((x) => x.time);
}

function closes(c: CandlestickData<Time>[]): number[] {
  return c.map((x) => x.close);
}

function toLineData(t: Time[], values: (number | null)[]): LineData<Time>[] {
  const out: LineData<Time>[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v != null && Number.isFinite(v)) {
      out.push({ time: t[i]!, value: v });
    }
  }
  return out;
}

/** Simple SMA; first `period - 1` points are null. */
function sma(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
      continue;
    }
    let s = 0;
    for (let j = 0; j < period; j++) s += values[i - j]!;
    out.push(s / period);
  }
  return out;
}

/** EMA seeded with SMA at index `period - 1`. */
function ema(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = [];
  const k = 2 / (period + 1);
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
      continue;
    }
    if (i === period - 1) {
      let s = 0;
      for (let j = 0; j < period; j++) s += values[i - j]!;
      out.push(s / period);
    } else {
      const prev = out[i - 1]!;
      out.push(values[i]! * k + prev * (1 - k));
    }
  }
  return out;
}

function emaOnSeries(values: number[], period: number): number[] {
  const out = new Array(values.length).fill(NaN);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i]!;
  let e = sum / period;
  out[period - 1] = e;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    e = values[i]! * k + e * (1 - k);
    out[i] = e;
  }
  return out;
}

export type OverlayLane = { data: LineData<Time>[]; color: string };

export function buildOverlayLanes(
  mapped: CandlestickData<Time>[],
  id: ChartIndicatorId,
  theme: "light" | "dark"
): OverlayLane[] {
  if (!isOverlayIndicator(id) || mapped.length === 0) return [];
  const t = candleTimes(mapped);
  const c = closes(mapped);
  const pal =
    theme === "dark"
      ? { a: "#fbbf24", b: "#a78bfa", mid: "#94a3b8", band: "rgba(148,163,184,0.7)" }
      : { a: "#b45309", b: "#6d28d9", mid: "#64748b", band: "rgba(100,116,139,0.75)" };

  if (id === "sma20") {
    return [{ data: toLineData(t, sma(c, 20)), color: pal.a }];
  }
  if (id === "ema20") {
    return [{ data: toLineData(t, ema(c, 20)), color: pal.b }];
  }

  const period = 20;
  const mult = 2;
  const mid = sma(c, period);
  const upper: (number | null)[] = [];
  const lower: (number | null)[] = [];
  for (let i = 0; i < c.length; i++) {
    if (mid[i] == null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    let ss = 0;
    for (let j = 0; j < period; j++) {
      const d = c[i - j]! - mid[i]!;
      ss += d * d;
    }
    const std = Math.sqrt(ss / period);
    upper.push(mid[i]! + mult * std);
    lower.push(mid[i]! - mult * std);
  }
  return [
    { data: toLineData(t, upper), color: pal.band },
    { data: toLineData(t, mid), color: pal.mid },
    { data: toLineData(t, lower), color: pal.band },
  ];
}

/** Wilder RSI (14). */
export function rsiLine(
  mapped: CandlestickData<Time>[],
  period = 14
): LineData<Time>[] {
  if (mapped.length < period + 1) return [];
  const t = candleTimes(mapped);
  const c = closes(mapped);
  const rsi: (number | null)[] = new Array(mapped.length).fill(null);

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const ch = c[i]! - c[i - 1]!;
    if (ch >= 0) avgGain += ch;
    else avgLoss -= ch;
  }
  avgGain /= period;
  avgLoss /= period;

  let i = period;
  const rs0 = avgLoss === 0 ? 100 : avgGain / avgLoss;
  rsi[i] = 100 - 100 / (1 + rs0);

  for (i = period + 1; i < c.length; i++) {
    const ch = c[i]! - c[i - 1]!;
    const gain = ch > 0 ? ch : 0;
    const loss = ch < 0 ? -ch : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsi[i] = 100 - 100 / (1 + rs);
  }

  return toLineData(t, rsi);
}

export function macdBundle(mapped: CandlestickData<Time>[]): {
  macd: LineData<Time>[];
  signal: LineData<Time>[];
  hist: HistogramData<Time>[];
} {
  const n = mapped.length;
  if (n === 0) {
    return { macd: [], signal: [], hist: [] };
  }
  const t = candleTimes(mapped);
  const c = closes(mapped);
  const e12 = emaOnSeries(c, 12);
  const e26 = emaOnSeries(c, 26);
  const macdRaw: number[] = new Array(n).fill(NaN);
  for (let i = 0; i < n; i++) {
    if (!Number.isNaN(e12[i]) && !Number.isNaN(e26[i])) {
      macdRaw[i] = e12[i]! - e26[i]!;
    }
  }

  const macdPts: { idx: number; v: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (!Number.isNaN(macdRaw[i])) macdPts.push({ idx: i, v: macdRaw[i]! });
  }
  if (macdPts.length < 9) {
    return { macd: [], signal: [], hist: [] };
  }

  const macdSeq = macdPts.map((p) => p.v);
  const sigSeq = emaOnSeries(macdSeq, 9);
  const signalByIdx = new Map<number, number>();
  for (let j = 0; j < macdPts.length; j++) {
    if (!Number.isNaN(sigSeq[j])) {
      signalByIdx.set(macdPts[j]!.idx, sigSeq[j]!);
    }
  }

  const macdLine: LineData<Time>[] = [];
  const signalLine: LineData<Time>[] = [];
  const hist: HistogramData<Time>[] = [];

  for (let i = 0; i < n; i++) {
    if (Number.isNaN(macdRaw[i])) continue;
    const m = macdRaw[i]!;
    macdLine.push({ time: t[i]!, value: m });
    const s = signalByIdx.get(i);
    if (s != null) {
      signalLine.push({ time: t[i]!, value: s });
      const h = m - s;
      hist.push({
        time: t[i]!,
        value: h,
        color: h >= 0 ? "rgba(34,197,94,0.55)" : "rgba(239,68,68,0.55)",
      });
    }
  }

  return { macd: macdLine, signal: signalLine, hist };
}
