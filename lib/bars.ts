export type OhlcBar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number | null;
};

/** Bucket OHLC bars by fixed period in seconds (e.g. 180 for 3-minute candles from 1m data). */
export function aggregateOhlc(bars: OhlcBar[], periodSeconds: number): OhlcBar[] {
  if (periodSeconds <= 60 || bars.length === 0) return bars;

  const sorted = [...bars].sort((a, b) => a.time - b.time);
  const out: OhlcBar[] = [];
  let bucket = -1;
  let cur: OhlcBar | null = null;

  for (const b of sorted) {
    const t = Math.floor(b.time / periodSeconds) * periodSeconds;
    if (t !== bucket) {
      if (cur) out.push(cur);
      bucket = t;
      cur = {
        time: t,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
        volume: b.volume ?? null,
      };
    } else if (cur) {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.close = b.close;
      const nextVolume = b.volume ?? 0;
      const curVolume = cur.volume ?? 0;
      cur.volume = curVolume + nextVolume;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Drop invalid times, sort ascending, dedupe by `time` (last wins). Fixes mis-ordered or 00:00/epoch glitches. */
export function sanitizeAndSortCandles(candles: OhlcBar[]): OhlcBar[] {
  const valid = candles.filter(
    (c) => Number.isFinite(c.time) && c.time > 0
  );
  valid.sort((a, b) => a.time - b.time);
  const byTime = new Map<number, OhlcBar>();
  for (const c of valid) {
    byTime.set(c.time, c);
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

/**
 * Roll lower-timeframe bars into one OHLC per calendar year (UTC).
 * Open = first bar’s open, close = last bar’s close, high/low = extrema, volume summed.
 */
export function aggregateOhlcByCalendarYear(bars: OhlcBar[]): OhlcBar[] {
  if (bars.length === 0) return bars;
  const sorted = [...bars].sort((a, b) => a.time - b.time);
  const groups = new Map<number, OhlcBar[]>();
  for (const b of sorted) {
    const y = new Date(b.time * 1000).getUTCFullYear();
    const g = groups.get(y);
    if (g) g.push(b);
    else groups.set(y, [b]);
  }
  const years = Array.from(groups.keys()).sort((a, b) => a - b);
  const out: OhlcBar[] = [];
  for (const year of years) {
    const chunk = groups.get(year)!;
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
      time: Date.UTC(year, 0, 1) / 1000,
      open: first.open,
      high,
      low,
      close: last.close,
      volume: volume || null,
    });
  }
  return out;
}
