"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  TickMarkType,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type HistogramData,
  type LineData,
  type Time,
} from "lightweight-charts";
import {
  CHART_PRESETS,
  defaultVisibleLogicalBarCount,
  isIntradayPreset,
  type ChartPreset,
} from "@/lib/chartPresets";
import {
  formatCrosshairTime,
  formatTimeTickMark,
} from "@/lib/chartTimeFormat";
import {
  buildOverlayLanes,
  CHART_INDICATORS,
  CHART_INDICATOR_LABELS,
  isOverlayIndicator,
  isSubPaneIndicator,
  macdBundle,
  rsiLine,
  type ChartIndicatorId,
} from "@/lib/chartIndicators";
import { useThemeStore } from "@/store/theme-store";
import { useWatchlistStore } from "@/store/watchlist-store";

const CHART_UI = {
  dark: {
    bg: "#09090b",
    text: "#a1a1aa",
    grid: "#27272a",
    border: "#3f3f46",
    sep: "#09090b",
    sepHover: "rgba(63,63,70,0.45)",
    cross: "#52525b",
  },
  light: {
    bg: "#fafafa",
    text: "#71717a",
    grid: "#e4e4e7",
    border: "#d4d4d8",
    sep: "#f4f4f5",
    sepHover: "rgba(82,82,91,0.35)",
    cross: "#a1a1aa",
  },
} as const;

/** Matches reference: interval code, duration, typical use. */
const PRESET_LABELS: Record<ChartPreset, string> = {
  "1m": "1m",
  "3m": "3m",
  "5m": "5m",
  "15m": "15m",
  "30m": "30m",
  "1h": "1H",
  "2h": "2H",
  "4h": "4H",
  "1d": "1D",
  "1w": "1W",
  "1mo": "1M",
  "1y": "1Y",
  "all": "All",
};

type Candle = {
  time: number | string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number | null;
};

const CHART_STYLES = ["candles", "bars", "line", "area", "baseline"] as const;
type ChartStyle = (typeof CHART_STYLES)[number];
const CHART_STYLE_LABEL: Record<ChartStyle, string> = {
  candles: "Candles",
  bars: "Bars",
  line: "Line",
  area: "Area",
  baseline: "Baseline",
};

type ChartDataCache = {
  mapped: CandlestickData<Time>[];
  line: LineData<Time>[];
  volume: HistogramData<Time>[];
  longName?: string;
  hasReportedVolume: boolean;
};

function cacheKey(symbol: string, preset: ChartPreset): string {
  return `${symbol}|${preset}`;
}

function volumeValue(v: number | null | undefined): number {
  if (v == null || Number.isNaN(v)) return 0;
  return Math.max(0, v);
}

// Volume uses `"right"` because it is rendered in a separate chart instance.

function addMainSeries(
  chart: IChartApi,
  style: ChartStyle,
  theme: "light" | "dark"
): {
  ohlc: ISeriesApi<"Candlestick"> | ISeriesApi<"Bar"> | null;
  line: ISeriesApi<"Line"> | ISeriesApi<"Area"> | ISeriesApi<"Baseline"> | null;
} {
  const up = "#22c55e";
  const down = "#ef4444";
  if (style === "candles") {
    return {
      ohlc: chart.addSeries(CandlestickSeries, {
        upColor: up,
        downColor: down,
        borderVisible: false,
        wickUpColor: up,
        wickDownColor: down,
        lastValueVisible: true,
        priceLineVisible: true,
      }),
      line: null,
    };
  }
  if (style === "bars") {
    return {
      ohlc: chart.addSeries(BarSeries, {
        upColor: up,
        downColor: down,
        thinBars: true,
        lastValueVisible: true,
        priceLineVisible: true,
      }),
      line: null,
    };
  }
  if (style === "line") {
    return {
      ohlc: null,
      line: chart.addSeries(LineSeries, {
        color: theme === "dark" ? "#38bdf8" : "#0284c7",
        lineWidth: 2,
        lastValueVisible: true,
        priceLineVisible: true,
      }),
    };
  }
  if (style === "area") {
    return {
      ohlc: null,
      line: chart.addSeries(AreaSeries, {
        lineColor: theme === "dark" ? "#38bdf8" : "#0284c7",
        topColor:
          theme === "dark" ? "rgba(56,189,248,0.35)" : "rgba(2,132,199,0.25)",
        bottomColor:
          theme === "dark" ? "rgba(56,189,248,0.03)" : "rgba(2,132,199,0.03)",
        lineWidth: 2,
        lastValueVisible: true,
        priceLineVisible: true,
      }),
    };
  }
  return {
    ohlc: null,
    line: chart.addSeries(BaselineSeries, {
      baseValue: { type: "price", price: 0 },
      topLineColor: up,
      topFillColor1: "rgba(34,197,94,0.25)",
      topFillColor2: "rgba(34,197,94,0.03)",
      bottomLineColor: down,
      bottomFillColor1: "rgba(239,68,68,0.25)",
      bottomFillColor2: "rgba(239,68,68,0.03)",
      lineWidth: 2,
      lastValueVisible: true,
      priceLineVisible: true,
    }),
  };
}

function timesEqual(a: Time | undefined, b: Time | undefined): boolean {
  if (a === undefined || b === undefined) return false;
  return a === b;
}

function clearOverlaySeries(
  chart: IChartApi,
  refs: MutableRefObject<ISeriesApi<"Line">[]>
) {
  for (const s of refs.current) {
    chart.removeSeries(s);
  }
  refs.current = [];
}

function applyOverlayIndicators(
  chart: IChartApi | null,
  mapped: CandlestickData<Time>[],
  id: ChartIndicatorId,
  theme: "light" | "dark",
  refs: MutableRefObject<ISeriesApi<"Line">[]>
) {
  if (!chart) return;
  clearOverlaySeries(chart, refs);
  if (!isOverlayIndicator(id) || mapped.length === 0) return;
  for (const lane of buildOverlayLanes(mapped, id, theme)) {
    const s = chart.addSeries(LineSeries, {
      color: lane.color,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    s.setData(lane.data);
    refs.current.push(s);
  }
}

export function StockChart() {
  const symbol = useWatchlistStore((s) => s.selectedSymbol);
  const chartPreset = useWatchlistStore((s) => s.chartPreset);
  const setChartPreset = useWatchlistStore((s) => s.setChartPreset);
  const chartStyle = useWatchlistStore((s) => s.chartStyle) as ChartStyle;
  const setChartStyle = useWatchlistStore((s) => s.setChartStyle) as (
    v: ChartStyle
  ) => void;
  const chartIndicator = useWatchlistStore((s) => s.chartIndicator);
  const setChartIndicator = useWatchlistStore((s) => s.setChartIndicator);
  const theme = useThemeStore((s) => s.theme);

  const chartStyleRef = useRef(chartStyle);
  chartStyleRef.current = chartStyle;
  const chartIndicatorForPollRef = useRef(chartIndicator);
  chartIndicatorForPollRef.current = chartIndicator;
  const themeForPollRef = useRef(theme);
  themeForPollRef.current = theme;

  const priceContainerRef = useRef<HTMLDivElement>(null);
  const volumeContainerRef = useRef<HTMLDivElement>(null);
  const indicatorContainerRef = useRef<HTMLDivElement>(null);
  const priceChartRef = useRef<IChartApi | null>(null);
  const volumeChartRef = useRef<IChartApi | null>(null);
  const indicatorChartRef = useRef<IChartApi | null>(null);
  const ohlcSeriesRef = useRef<
    ISeriesApi<"Candlestick"> | ISeriesApi<"Bar"> | null
  >(null);
  const lineSeriesRef = useRef<
    ISeriesApi<"Line"> | ISeriesApi<"Area"> | ISeriesApi<"Baseline"> | null
  >(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const overlayLineSeriesRef = useRef<ISeriesApi<"Line">[]>([]);
  const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdLineRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdSignalRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdHistRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const timeScaleFitKeyRef = useRef<string | null>(null);
  /** Skip one style-swap after chart mount/rebuild (initial series already correct). */
  const skipNextStyleSwapRef = useRef(true);
  const dataCacheRef = useRef<Map<string, ChartDataCache>>(new Map());
  const syncingTimeScaleRef = useRef(false);

  const [title, setTitle] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [volumeReportedByProvider, setVolumeReportedByProvider] = useState(true);

  const fetchAndMap = useCallback(async () => {
    if (!symbol) return null;
    const res = await fetch(
      `/api/chart?symbol=${encodeURIComponent(symbol)}&preset=${encodeURIComponent(chartPreset)}`
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Chart request failed");
    const candles: Candle[] = data.candles ?? [];
    const mapped: CandlestickData<Time>[] = candles.map((c) => ({
      time: c.time as Time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    const line: LineData<Time>[] = candles.map((c) => ({
      time: c.time as Time,
      value: c.close,
    }));
    const volume: HistogramData<Time>[] = candles.map((c) => {
      const up = c.close >= c.open;
      return {
        time: c.time as Time,
        value: volumeValue(c.volume),
        color: up ? "rgba(34,197,94,0.55)" : "rgba(239,68,68,0.55)",
      };
    });
    /** Yahoo often omits volume for indices (e.g. NIFTY) — then every bar maps to 0. */
    const hasReportedVolume = candles.some(
      (c) => c.volume != null && Number(c.volume) > 0
    );

    return {
      mapped,
      line,
      volume,
      longName: data.longName as string | undefined,
      hasReportedVolume,
    };
  }, [symbol, chartPreset]);

  // Create two separate charts: price (top) and volume (bottom). Do NOT depend on chartStyle.
  useEffect(() => {
    if (!priceContainerRef.current || !volumeContainerRef.current || !symbol) return;

    const priceEl = priceContainerRef.current;
    const volumeEl = volumeContainerRef.current;
    const ui = theme === "dark" ? CHART_UI.dark : CHART_UI.light;
    const userLocale =
      typeof navigator !== "undefined" ? navigator.language : "en-US";

    const priceChart = createChart(priceEl, {
      localization: {
        locale: userLocale,
        dateFormat: "dd MMM yyyy",
        timeFormatter: (time: Time) => formatCrosshairTime(time, userLocale),
      },
      layout: {
        background: { type: ColorType.Solid, color: ui.bg },
        textColor: ui.text,
        attributionLogo: true,
      },
      grid: {
        vertLines: { color: ui.grid },
        horzLines: { color: ui.grid },
      },
      rightPriceScale: {
        borderColor: ui.border,
        scaleMargins: { top: 0.05, bottom: 0.05 },
        alignLabels: false,
        entireTextOnly: false,
        ensureEdgeTickMarksVisible: true,
        ticksVisible: true,
        minimumWidth: 80,
      },
      leftPriceScale: { visible: false },
      timeScale: {
        borderColor: ui.border,
        visible: false,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
        barSpacing: 8,
        minBarSpacing: 0.35,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType, locale: string) =>
          formatTimeTickMark(time, tickMarkType, locale || userLocale),
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: ui.cross, width: 1, style: 3, labelVisible: true },
        horzLine: { color: ui.cross, width: 1, style: 3, labelVisible: true },
      },
    });

    const style = chartStyleRef.current;
    const { ohlc, line } = addMainSeries(priceChart, style, theme);
    ohlcSeriesRef.current = ohlc;
    lineSeriesRef.current = line;

    const volumeChart = createChart(volumeEl, {
      localization: {
        locale: userLocale,
        dateFormat: "dd MMM yyyy",
        timeFormatter: (time: Time) => formatCrosshairTime(time, userLocale),
      },
      layout: {
        background: { type: ColorType.Solid, color: ui.bg },
        textColor: ui.text,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: ui.grid },
        horzLines: { color: ui.grid },
      },
      rightPriceScale: {
        borderColor: ui.border,
        scaleMargins: { top: 0.15, bottom: 0.05 },
        alignLabels: false,
        entireTextOnly: false,
        ensureEdgeTickMarksVisible: true,
        ticksVisible: true,
        autoScale: true,
        minimumWidth: 80,
      },
      leftPriceScale: { visible: false },
      timeScale: {
        borderColor: ui.border,
        visible: true,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
        barSpacing: 8,
        minBarSpacing: 0.35,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType, locale: string) =>
          formatTimeTickMark(time, tickMarkType, locale || userLocale),
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: ui.cross, width: 1, style: 3, labelVisible: true },
        horzLine: { color: ui.cross, width: 1, style: 3, labelVisible: false },
      },
    });

    const volumeSeries = volumeChart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "right",
      color: "#71717a",
      base: 0,
      lastValueVisible: true,
      priceLineVisible: false,
    });

    // Right price scale options are applied via `rightPriceScale` above.
    // Time-scale sync (price / volume / optional indicator) lives in a dedicated effect below.

    priceChartRef.current = priceChart;
    volumeChartRef.current = volumeChart;
    volumeSeriesRef.current = volumeSeries;
    skipNextStyleSwapRef.current = true;

    const ro = new ResizeObserver(() => {
      if (!priceContainerRef.current || !volumeContainerRef.current) return;
      const pr = priceContainerRef.current.getBoundingClientRect();
      const vr = volumeContainerRef.current.getBoundingClientRect();
      priceChart.applyOptions({ width: pr.width, height: pr.height });
      volumeChart.applyOptions({ width: vr.width, height: vr.height });
    });
    ro.observe(priceEl);
    ro.observe(volumeEl);
    const pr0 = priceEl.getBoundingClientRect();
    const vr0 = volumeEl.getBoundingClientRect();
    priceChart.applyOptions({ width: pr0.width, height: pr0.height });
    volumeChart.applyOptions({ width: vr0.width, height: vr0.height });

    return () => {
      ro.disconnect();
      for (const s of overlayLineSeriesRef.current) {
        try {
          priceChart.removeSeries(s);
        } catch {
          /* chart may be removing */
        }
      }
      overlayLineSeriesRef.current = [];
      priceChart.remove();
      volumeChart.remove();
      priceChartRef.current = null;
      volumeChartRef.current = null;
      ohlcSeriesRef.current = null;
      lineSeriesRef.current = null;
      volumeSeriesRef.current = null;
      timeScaleFitKeyRef.current = null;
      skipNextStyleSwapRef.current = true;
    };
  }, [symbol, theme, chartPreset]);

  // RSI / MACD in a third chart (separate from price overlays).
  useEffect(() => {
    if (!indicatorContainerRef.current || !symbol) return;
    const need = isSubPaneIndicator(chartIndicator);
    if (!need) {
      if (indicatorChartRef.current) {
        indicatorChartRef.current.remove();
        indicatorChartRef.current = null;
      }
      rsiSeriesRef.current = null;
      macdLineRef.current = null;
      macdSignalRef.current = null;
      macdHistRef.current = null;
      return;
    }

    const el = indicatorContainerRef.current;
    const ui = theme === "dark" ? CHART_UI.dark : CHART_UI.light;
    const userLocale =
      typeof navigator !== "undefined" ? navigator.language : "en-US";

    if (indicatorChartRef.current) {
      indicatorChartRef.current.remove();
      indicatorChartRef.current = null;
    }
    rsiSeriesRef.current = null;
    macdLineRef.current = null;
    macdSignalRef.current = null;
    macdHistRef.current = null;

    const indChart = createChart(el, {
      localization: {
        locale: userLocale,
        dateFormat: "dd MMM yyyy",
        timeFormatter: (time: Time) => formatCrosshairTime(time, userLocale),
      },
      layout: {
        background: { type: ColorType.Solid, color: ui.bg },
        textColor: ui.text,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: ui.grid },
        horzLines: { color: ui.grid },
      },
      rightPriceScale: {
        borderColor: ui.border,
        scaleMargins: { top: 0.12, bottom: 0.08 },
        alignLabels: false,
        entireTextOnly: false,
        ensureEdgeTickMarksVisible: true,
        ticksVisible: true,
        autoScale: true,
        minimumWidth: 80,
      },
      leftPriceScale: { visible: false },
      timeScale: {
        borderColor: ui.border,
        visible: false,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
        barSpacing: 8,
        minBarSpacing: 0.35,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType, locale: string) =>
          formatTimeTickMark(time, tickMarkType, locale || userLocale),
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: ui.cross, width: 1, style: 3, labelVisible: true },
        horzLine: { color: ui.cross, width: 1, style: 3, labelVisible: false },
      },
    });

    if (chartIndicator === "rsi14") {
      const l = indChart.addSeries(LineSeries, {
        color: theme === "dark" ? "#c4b5fd" : "#6d28d9",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
      });
      rsiSeriesRef.current = l;
    } else {
      const m = indChart.addSeries(LineSeries, {
        color: theme === "dark" ? "#38bdf8" : "#0284c7",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
      });
      const s = indChart.addSeries(LineSeries, {
        color: theme === "dark" ? "#fbbf24" : "#d97706",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
      });
      const h = indChart.addSeries(HistogramSeries, {
        priceScaleId: "right",
        priceFormat: { type: "price", precision: 4, minMove: 0.0001 },
        color: "#71717a",
        base: 0,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      macdLineRef.current = m;
      macdSignalRef.current = s;
      macdHistRef.current = h;
    }

    indicatorChartRef.current = indChart;

    const ro = new ResizeObserver(() => {
      if (!indicatorContainerRef.current) return;
      const r = indicatorContainerRef.current.getBoundingClientRect();
      indChart.applyOptions({ width: r.width, height: r.height });
    });
    ro.observe(el);
    const r0 = el.getBoundingClientRect();
    indChart.applyOptions({ width: r0.width, height: r0.height });

    return () => {
      ro.disconnect();
      indChart.remove();
      if (indicatorChartRef.current === indChart) {
        indicatorChartRef.current = null;
      }
      rsiSeriesRef.current = null;
      macdLineRef.current = null;
      macdSignalRef.current = null;
      macdHistRef.current = null;
    };
  }, [symbol, theme, chartPreset, chartIndicator]);

  // Keep price / volume / (optional) indicator time ranges aligned (runs after indicator chart exists).
  useEffect(() => {
    const p = priceChartRef.current;
    const v = volumeChartRef.current;
    const i = indicatorChartRef.current;
    if (!p || !v) return;

    const onPrice = () => {
      if (syncingTimeScaleRef.current) return;
      const range = p.timeScale().getVisibleLogicalRange();
      if (!range) return;
      syncingTimeScaleRef.current = true;
      v.timeScale().setVisibleLogicalRange(range);
      i?.timeScale().setVisibleLogicalRange(range);
      syncingTimeScaleRef.current = false;
    };
    const onVolume = () => {
      if (syncingTimeScaleRef.current) return;
      const range = v.timeScale().getVisibleLogicalRange();
      if (!range) return;
      syncingTimeScaleRef.current = true;
      p.timeScale().setVisibleLogicalRange(range);
      i?.timeScale().setVisibleLogicalRange(range);
      syncingTimeScaleRef.current = false;
    };
    const onInd =
      i != null
        ? () => {
            if (syncingTimeScaleRef.current) return;
            const range = i.timeScale().getVisibleLogicalRange();
            if (!range) return;
            syncingTimeScaleRef.current = true;
            p.timeScale().setVisibleLogicalRange(range);
            v.timeScale().setVisibleLogicalRange(range);
            syncingTimeScaleRef.current = false;
          }
        : null;

    p.timeScale().subscribeVisibleLogicalRangeChange(onPrice);
    v.timeScale().subscribeVisibleLogicalRangeChange(onVolume);
    if (onInd && i) i.timeScale().subscribeVisibleLogicalRangeChange(onInd);

    return () => {
      p.timeScale().unsubscribeVisibleLogicalRangeChange(onPrice);
      v.timeScale().unsubscribeVisibleLogicalRangeChange(onVolume);
      if (onInd) i!.timeScale().unsubscribeVisibleLogicalRangeChange(onInd);
    };
  }, [symbol, theme, chartPreset, chartIndicator]);

  // Style change: swap main series only (no chart teardown), hydrate from cache — instant.
  useEffect(() => {
    const chart = priceChartRef.current;
    if (!chart || !symbol) return;
    if (skipNextStyleSwapRef.current) {
      skipNextStyleSwapRef.current = false;
      return;
    }

    if (ohlcSeriesRef.current) {
      chart.removeSeries(ohlcSeriesRef.current);
      ohlcSeriesRef.current = null;
    }
    if (lineSeriesRef.current) {
      chart.removeSeries(lineSeriesRef.current);
      lineSeriesRef.current = null;
    }

    const { ohlc, line } = addMainSeries(chart, chartStyle, theme);
    ohlcSeriesRef.current = ohlc;
    lineSeriesRef.current = line;

    const paneSeries = (ohlc ?? line)!;
    paneSeries.getPane().setStretchFactor(3);

    const key = cacheKey(symbol, chartPreset);
    const cached = dataCacheRef.current.get(key);
    if (cached) {
      if (ohlc) {
        (ohlc as ISeriesApi<"Candlestick">).setData(cached.mapped);
      } else if (line) {
        (line as ISeriesApi<"Line">).setData(cached.line);
      }
      applyOverlayIndicators(
        chart,
        cached.mapped,
        chartIndicator,
        theme,
        overlayLineSeriesRef
      );
      if (isSubPaneIndicator(chartIndicator)) {
        if (chartIndicator === "rsi14" && rsiSeriesRef.current) {
          rsiSeriesRef.current.setData(rsiLine(cached.mapped));
          rsiSeriesRef.current.priceScale().applyOptions({ autoScale: false });
          rsiSeriesRef.current.priceScale().setVisibleRange({ from: 0, to: 100 });
        }
        if (chartIndicator === "macd") {
          const b = macdBundle(cached.mapped);
          macdLineRef.current?.setData(b.macd);
          macdSignalRef.current?.setData(b.signal);
          macdHistRef.current?.setData(b.hist);
        }
      }
    }
  }, [chartStyle, symbol, chartPreset, theme, chartIndicator]);

  useEffect(() => {
    if (!symbol || (!ohlcSeriesRef.current && !lineSeriesRef.current)) return;

    let cancelled = false;

    const applyInitialFit = (n: number) => {
      if (n <= 0 || !priceChartRef.current || !volumeChartRef.current) return;
      requestAnimationFrame(() => {
        if (!priceChartRef.current || !volumeChartRef.current) return;
        const ts = priceChartRef.current.timeScale();
        if (isIntradayPreset(chartPreset)) {
          const want = defaultVisibleLogicalBarCount(chartPreset);
          if (n > want) {
            const from = Math.max(0, n - want);
            ts.setVisibleLogicalRange({ from, to: n - 1 });
          } else {
            ts.fitContent();
          }
        } else {
          ts.fitContent();
        }
        const range = priceChartRef.current.timeScale().getVisibleLogicalRange();
        if (range) {
          volumeChartRef.current.timeScale().setVisibleLogicalRange(range);
          indicatorChartRef.current?.timeScale().setVisibleLogicalRange(range);
        }
      });
    };

    const pushIndicatorData = (mapped: CandlestickData<Time>[]) => {
      const ind = chartIndicatorForPollRef.current;
      applyOverlayIndicators(
        priceChartRef.current,
        mapped,
        ind,
        themeForPollRef.current,
        overlayLineSeriesRef
      );
      if (!isSubPaneIndicator(ind)) return;
      if (ind === "rsi14" && rsiSeriesRef.current) {
        rsiSeriesRef.current.setData(rsiLine(mapped));
        rsiSeriesRef.current.priceScale().applyOptions({ autoScale: false });
        rsiSeriesRef.current.priceScale().setVisibleRange({ from: 0, to: 100 });
      }
      if (ind === "macd") {
        const b = macdBundle(mapped);
        macdLineRef.current?.setData(b.macd);
        macdSignalRef.current?.setData(b.signal);
        macdHistRef.current?.setData(b.hist);
      }
    };

    const apply = async (opts: { isPoll: boolean }) => {
      if (!opts.isPoll) {
        setLoading(true);
      }
      setErr(null);
      try {
        const result = await fetchAndMap();
        if (cancelled || !result) return;

        const key = cacheKey(symbol, chartPreset);
        const cached = dataCacheRef.current.get(key);

        let usedIncremental = false;
        if (opts.isPoll && cached && result.mapped.length > 0) {
          const nOld = cached.mapped.length;
          const lastNew = result.mapped[result.mapped.length - 1];
          const lastOld = cached.mapped[nOld - 1];
          const volNew = result.volume[result.volume.length - 1];

          const prefixMatches =
            nOld > 0 &&
            result.mapped.length >= nOld &&
            (() => {
              for (let i = 0; i < nOld; i++) {
                if (!timesEqual(result.mapped[i].time, cached.mapped[i].time)) {
                  return false;
                }
              }
              return true;
            })();

          if (
            result.mapped.length === nOld &&
            lastNew &&
            lastOld &&
            timesEqual(lastNew.time, lastOld.time)
          ) {
            if (ohlcSeriesRef.current) {
              (ohlcSeriesRef.current as ISeriesApi<"Candlestick" | "Bar">).update(
                lastNew
              );
            } else if (lineSeriesRef.current) {
              const pt = result.line[result.line.length - 1];
              if (pt) lineSeriesRef.current.update(pt);
            }
            if (volNew && volumeSeriesRef.current) {
              volumeSeriesRef.current.update(volNew);
            }
            usedIncremental = true;
          } else if (result.mapped.length > nOld && prefixMatches) {
            const ohlc = ohlcSeriesRef.current;
            const ln = lineSeriesRef.current;
            for (let i = nOld; i < result.mapped.length; i++) {
              if (ohlc) {
                (ohlc as ISeriesApi<"Candlestick" | "Bar">).update(result.mapped[i]);
              }
              if (ln && result.line[i]) {
                ln.update(result.line[i]);
              }
              const v = result.volume[i];
              if (v && volumeSeriesRef.current) {
                volumeSeriesRef.current.update(v);
              }
            }
            usedIncremental = true;
          }
        }

        if (!usedIncremental) {
          if (ohlcSeriesRef.current) {
            (ohlcSeriesRef.current as ISeriesApi<"Candlestick">).setData(
              result.mapped
            );
          } else if (lineSeriesRef.current) {
            (lineSeriesRef.current as ISeriesApi<"Line">).setData(result.line);
          }
          volumeSeriesRef.current?.setData(result.volume);
        }

        dataCacheRef.current.set(key, {
          mapped: result.mapped,
          line: result.line,
          volume: result.volume,
          longName: result.longName,
          hasReportedVolume: result.hasReportedVolume,
        });

        setVolumeReportedByProvider(result.hasReportedVolume);

        pushIndicatorData(result.mapped);

        const fitKey = `${symbol}:${chartPreset}`;
        if (
          !usedIncremental &&
          result.mapped.length > 0 &&
          priceChartRef.current &&
          timeScaleFitKeyRef.current !== fitKey
        ) {
          timeScaleFitKeyRef.current = fitKey;
          applyInitialFit(result.mapped.length);
        }

        // No manual volume-scale syncing: keep autoscale for both panes (faster, avoids visual gaps).

        setTitle(result.longName ?? symbol);
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : "Chart error");
          ohlcSeriesRef.current?.setData([]);
          lineSeriesRef.current?.setData([]);
          volumeSeriesRef.current?.setData([]);
          if (priceChartRef.current) {
            clearOverlaySeries(priceChartRef.current, overlayLineSeriesRef);
          }
          rsiSeriesRef.current?.setData([]);
          macdLineRef.current?.setData([]);
          macdSignalRef.current?.setData([]);
          macdHistRef.current?.setData([]);
        }
      } finally {
        if (!cancelled && !opts.isPoll) setLoading(false);
      }
    };

    void apply({ isPoll: false });
    const poll = setInterval(() => void apply({ isPoll: true }), 20_000);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [symbol, chartPreset, fetchAndMap, theme]);

  // Indicator change: reuse cached OHLC (no refetch).
  useEffect(() => {
    if (!symbol) return;
    const key = cacheKey(symbol, chartPreset);
    const cached = dataCacheRef.current.get(key);
    if (!cached?.mapped.length) return;
    applyOverlayIndicators(
      priceChartRef.current,
      cached.mapped,
      chartIndicator,
      theme,
      overlayLineSeriesRef
    );
    if (chartIndicator === "rsi14" && rsiSeriesRef.current) {
      rsiSeriesRef.current.setData(rsiLine(cached.mapped));
      rsiSeriesRef.current.priceScale().applyOptions({ autoScale: false });
      rsiSeriesRef.current.priceScale().setVisibleRange({ from: 0, to: 100 });
    } else if (chartIndicator === "macd") {
      const b = macdBundle(cached.mapped);
      macdLineRef.current?.setData(b.macd);
      macdSignalRef.current?.setData(b.signal);
      macdHistRef.current?.setData(b.hist);
    } else {
      rsiSeriesRef.current?.setData([]);
      macdLineRef.current?.setData([]);
      macdSignalRef.current?.setData([]);
      macdHistRef.current?.setData([]);
    }
  }, [chartIndicator, theme, symbol, chartPreset]);

  if (!symbol) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-100/50 p-8 text-center text-sm text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900/30 dark:text-zinc-500">
        Select a symbol from your watchlist to view OHLC candles. Add symbols via search.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-mono text-lg font-semibold text-zinc-900 dark:text-zinc-100">{symbol}</h2>
          {title && <p className="text-sm text-zinc-600 dark:text-zinc-400">{title}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {loading && (
            <span className="text-xs text-zinc-500 dark:text-zinc-500" aria-live="polite">
              Loading…
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor="chart-timeframe"
          className="shrink-0 text-xs font-medium text-zinc-600 dark:text-zinc-500"
        >
          Timeframe
        </label>
        <select
          id="chart-timeframe"
          value={chartPreset}
          onChange={(e) => setChartPreset(e.target.value as ChartPreset)}
          className="min-w-[5.5rem] w-max max-w-[11rem] rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-8 text-sm text-zinc-900 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
        >
          {CHART_PRESETS.map((p) => (
            <option key={p} value={p}>
              {PRESET_LABELS[p]}
            </option>
          ))}
        </select>

        <label
          htmlFor="chart-style"
          className="ml-1 shrink-0 text-xs font-medium text-zinc-600 dark:text-zinc-500"
        >
          Style
        </label>
        <select
          id="chart-style"
          value={chartStyle}
          onChange={(e) => setChartStyle(e.target.value as ChartStyle)}
          className="min-w-[7.5rem] w-max max-w-[11rem] rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-8 text-sm text-zinc-900 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
        >
          {CHART_STYLES.map((s) => (
            <option key={s} value={s}>
              {CHART_STYLE_LABEL[s]}
            </option>
          ))}
        </select>

        <label
          htmlFor="chart-indicator"
          className="ml-1 shrink-0 text-xs font-medium text-zinc-600 dark:text-zinc-500"
        >
          Indicator
        </label>
        <select
          id="chart-indicator"
          value={chartIndicator}
          onChange={(e) => setChartIndicator(e.target.value as ChartIndicatorId)}
          className="min-w-[10rem] w-max max-w-[14rem] rounded-lg border border-zinc-300 bg-white py-2 pl-3 pr-8 text-sm text-zinc-900 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
        >
          {CHART_INDICATORS.map((id) => (
            <option key={id} value={id}>
              {CHART_INDICATOR_LABELS[id]}
            </option>
          ))}
        </select>
      </div>

      {err && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {err}
        </p>
      )}

      <div className="space-y-1">
        <div className="w-full overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950">
          <div
            ref={priceContainerRef}
            className="h-[min(430px,55vh)] min-h-[280px] w-full"
          />
          <div className="h-px w-full bg-zinc-200 dark:bg-zinc-800" />
          <div
            ref={volumeContainerRef}
            className="h-[140px] w-full"
          />
          {isSubPaneIndicator(chartIndicator) && (
            <>
              <div className="h-px w-full bg-zinc-200 dark:bg-zinc-800" />
              <div
                ref={indicatorContainerRef}
                className="h-[120px] w-full"
              />
            </>
          )}
        </div>
        <p className="text-[10px] text-zinc-500 dark:text-zinc-600">
          Intraday: view starts on the latest bars (readable width); drag sideways for older history, scroll
          to zoom. Price, volume, and sub-pane indicators use separate charts with a synced time scale. Indicators are
          computed locally (Lightweight Charts does not load TradingView’s proprietary indicator library).
        </p>
        {!volumeReportedByProvider && (
          <p className="text-[10px] text-amber-700/90 dark:text-amber-500/90" role="status">
            Volume shows as 0 because Yahoo did not return per-bar volume for this symbol (common for{" "}
            <span className="font-medium">indices</span> and some instruments). Try an individual stock ticker for real
            volume.
          </p>
        )}
      </div>

      <p className="text-[10px] text-zinc-500 dark:text-zinc-600">
        Data via Yahoo Finance (unofficial). Poll refreshes about every 20s (last bar updates in place when
        possible).
      </p>
    </div>
  );
}
