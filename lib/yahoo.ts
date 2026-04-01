import YahooFinance from "yahoo-finance2";

type YahooClient = InstanceType<typeof YahooFinance>;

const globalForYahoo = globalThis as unknown as {
  yahooFinance?: YahooClient;
};

export function getYahooFinance() {
  if (!globalForYahoo.yahooFinance) {
    globalForYahoo.yahooFinance = new YahooFinance();
  }
  return globalForYahoo.yahooFinance;
}
