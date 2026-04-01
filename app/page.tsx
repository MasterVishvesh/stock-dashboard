import { SearchBar } from "@/components/SearchBar";
import { StockChart } from "@/components/StockChart";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Watchlist } from "@/components/Watchlist";

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-slate-200 bg-white/85 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 sm:block">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-zinc-50">
                Stock dashboard
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-zinc-500">
                Search, watchlist, and OHLC charts (Yahoo Finance data).
              </p>
            </div>
            <div className="sm:hidden">
              <ThemeToggle />
            </div>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:max-w-6xl sm:flex-row sm:items-center sm:justify-end">
            <SearchBar />
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,380px)_1fr]">
        <aside className="order-2 lg:order-1">
          <Watchlist />
        </aside>
        <section className="order-1 min-w-0 lg:order-2">
          <StockChart />
        </section>
      </main>
    </div>
  );
}
