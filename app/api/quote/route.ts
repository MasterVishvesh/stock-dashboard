import { NextRequest, NextResponse } from "next/server";
import { getYahooFinance } from "@/lib/yahoo";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const symbolsParam = req.nextUrl.searchParams.get("symbols")?.trim();
  const single = req.nextUrl.searchParams.get("symbol")?.trim();

  const raw = symbolsParam ?? single;
  if (!raw) {
    return NextResponse.json({ error: "Missing symbol or symbols" }, { status: 400 });
  }

  const symbols = Array.from(
    new Set(
      raw
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    )
  ).slice(0, 40);

  if (symbols.length === 0) {
    return NextResponse.json({ error: "No symbols" }, { status: 400 });
  }

  try {
    const yf = getYahooFinance();
    const quotes = await yf.quote(symbols.length === 1 ? symbols[0]! : symbols, {
      fields: [
        "symbol",
        "shortName",
        "longName",
        "regularMarketPrice",
        "regularMarketChange",
        "regularMarketChangePercent",
        "regularMarketTime",
        "currency",
        "exchangeDataDelayedBy",
        "marketState",
      ],
    });

    const list = Array.isArray(quotes) ? quotes : [quotes];
    const payload = list.map((q) => ({
      symbol: q.symbol,
      name: q.longName ?? q.shortName ?? q.symbol,
      price: q.regularMarketPrice ?? null,
      change: q.regularMarketChange ?? null,
      changePercent: q.regularMarketChangePercent ?? null,
      time: q.regularMarketTime
        ? Math.floor(new Date(q.regularMarketTime).getTime() / 1000)
        : null,
      currency: q.currency ?? null,
      delayedMinutes: q.exchangeDataDelayedBy ?? null,
      marketState: q.marketState ?? null,
    }));

    return NextResponse.json({ quotes: payload });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Quote failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
