import { TickMarkType, type Time } from "lightweight-charts";

/** Convert chart `Time` (UTCTimestamp seconds, business day string, or object) to UTC milliseconds. */
export function chartTimeToUtcMs(t: Time): number {
  if (typeof t === "number") {
    if (!Number.isFinite(t) || t <= 0) return NaN;
    return t * 1000;
  }
  if (typeof t === "string") {
    const ms = new Date(t).getTime();
    return Number.isFinite(ms) ? ms : NaN;
  }
  if (typeof t === "object" && t !== null && "year" in t) {
    const bd = t as { year: number; month: number; day: number };
    return Date.UTC(bd.year, bd.month - 1, bd.day);
  }
  return NaN;
}

/** Axis tick labels: clear intraday times (24h) and day/month labels (no bare “30”). */
export function formatTimeTickMark(
  time: Time,
  tickMarkType: TickMarkType,
  locale: string
): string | null {
  const ms = chartTimeToUtcMs(time);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  switch (tickMarkType) {
    case TickMarkType.Year:
      return d.toLocaleDateString(locale, { year: "numeric" });
    case TickMarkType.Month:
      return d.toLocaleDateString(locale, { month: "short", year: "2-digit" });
    case TickMarkType.DayOfMonth:
      return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
    case TickMarkType.Time:
    case TickMarkType.TimeWithSeconds:
      return d.toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    default:
      return null;
  }
}

/** Crosshair / hover label for the vertical time line. */
export function formatCrosshairTime(time: Time, locale: string): string {
  const ms = chartTimeToUtcMs(time);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  if (typeof time === "string") {
    return d.toLocaleDateString(locale, {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }
  if (typeof time === "object" && time !== null && "year" in time) {
    return d.toLocaleDateString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }
  return d.toLocaleString(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
