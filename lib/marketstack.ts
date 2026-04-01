const API_BASE =
  process.env.MARKETSTACK_BASE_URL?.trim() || "https://api.marketstack.com/v2";

type Params = Record<string, string | number | undefined>;

type ErrorPayload = {
  error?: {
    code?: string;
    message?: string;
    context?: unknown;
  };
};

export type MarketstackBar = {
  symbol?: string;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  close?: number | null;
  volume?: number | null;
  date?: string;
  exchange?: string;
  name?: string;
};

export function requireMarketstackKey(): string {
  const key = process.env.MARKETSTACK_API_KEY?.trim();
  if (!key) {
    throw new Error("Missing MARKETSTACK_API_KEY env variable");
  }
  return key;
}

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function toUrl(path: string, params: Params): string {
  const url = new URL(path, API_BASE.endsWith("/") ? API_BASE : `${API_BASE}/`);
  url.searchParams.set("access_key", requireMarketstackKey());
  for (const [k, v] of Object.entries(params)) {
    if (v != null) url.searchParams.set(k, String(v));
  }
  return url.toString();
}

export async function marketstackFetch<T>(
  path: string,
  params: Params
): Promise<T> {
  const url = toUrl(path, params);
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  const json = (await res.json()) as T & ErrorPayload;

  if (!res.ok || json.error) {
    const err = json.error?.message || `Marketstack request failed (${res.status})`;
    throw new Error(err);
  }
  return json;
}

export function toUnixSeconds(date: string | undefined): number | null {
  if (!date) return null;
  const ms = new Date(date).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / 1000);
}
