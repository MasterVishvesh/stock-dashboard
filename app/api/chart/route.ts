import { NextRequest, NextResponse } from "next/server";
import { getYahooFinance } from "@/lib/yahoo";
import type { OhlcBar } from "@/lib/bars";
import { sanitizeAndSortCandles } from "@/lib/bars";
import {
  applyPresetPostProcess,
  candlesToClientFormat,
  normalizePresetParam,
  resolvePreset,
} from "@/lib/chartPresets";

export const dynamic = "force-dynamic";

const DEFAULT_PRESET = "5m";

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol")?.trim().toUpperCase();
  const rawPreset =
    req.nextUrl.searchParams.get("preset")?.trim() ?? DEFAULT_PRESET;
  const preset = normalizePresetParam(rawPreset) ?? DEFAULT_PRESET;

  if (!symbol) {
    return NextResponse.json({ error: "Missing symbol" }, { status: 400 });
  }

  const plan = resolvePreset(preset);

  try {
    const yf = getYahooFinance();
    const fetchChart = async (period1: Date) => {
      return await yf.chart(symbol, {
        period1,
        period2: plan.period2,
        interval: plan.yahoo,
        return: "array",
      });
    };

    // `All`: expand to first trading day if Yahoo provides it in meta.
    const probe = await fetchChart(plan.period1);
    const firstTradeDate =
      plan.allRange && probe.meta?.firstTradeDate instanceof Date
        ? probe.meta.firstTradeDate
        : null;
    const result = firstTradeDate ? await fetchChart(firstTradeDate) : probe;

    const quotes = result.quotes ?? [];
    let candles: OhlcBar[] = [];

    for (const q of quotes) {
      if (
        q.open == null ||
        q.high == null ||
        q.low == null ||
        q.close == null
      ) {
        continue;
      }
      const ms = new Date(q.date).getTime();
      if (!Number.isFinite(ms)) continue;
      const t = Math.floor(ms / 1000);
      if (t <= 0) continue;
      candles.push({
        time: t,
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume ?? null,
      });
    }

    candles = applyPresetPostProcess(candles, plan);
    candles = sanitizeAndSortCandles(candles);
    const candlesOut = candlesToClientFormat(candles, plan.timeFormat);

    const meta = result.meta;
    return NextResponse.json({
      symbol: meta.symbol ?? symbol,
      currency: meta.currency,
      longName: meta.longName ?? meta.shortName,
      preset,
      timeFormat: plan.timeFormat,
      candles: candlesOut,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Chart failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
