import { NextRequest, NextResponse } from "next/server";
import { getYahooFinance } from "@/lib/yahoo";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ error: "Missing q" }, { status: 400 });
  }

  try {
    const yf = getYahooFinance();
    const result = await yf.search(q, { quotesCount: 12, newsCount: 0 });

    const quotes = result.quotes
      .filter((row: unknown): row is { symbol: string; longname?: string; shortname?: string; exchange?: string; quoteType?: string } => {
        if (!row || typeof row !== "object") return false;
        const r = row as Record<string, unknown>;
        return typeof r.symbol === "string" && r.isYahooFinance === true;
      })
      .map((row) => ({
        symbol: row.symbol,
        name: row.longname ?? row.shortname ?? row.symbol,
        exchange: row.exchange,
        type: "quoteType" in row ? row.quoteType : undefined,
      }));

    return NextResponse.json({ quotes });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Search failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
