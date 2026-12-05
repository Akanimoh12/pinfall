import { pool } from "@/config";

/** Everything the user sees is "USD per mWETH". The pool may hold mWETH as token0 or token1. */
const Q96 = 2 ** 96;
const LOG_BASE = Math.log(1.0001);

export const sqrtX96ToUsd = (sqrtPriceX96: bigint): number => {
  const p = (Number(sqrtPriceX96) / Q96) ** 2; // token1 per token0 (both 18 decimals)
  return pool.wethIsToken0 ? p : 1 / p;
};

export const tickToUsd = (tick: number): number => {
  const p = Math.pow(1.0001, tick);
  return pool.wethIsToken0 ? p : 1 / p;
};

const usdToPoolPrice = (usd: number) => (pool.wethIsToken0 ? usd : 1 / usd);

/** The line as a pool tick. Selling mWETH: token0 triggers at tick <= line, token1 at tick >= line. */
export const usdToTick = (usd: number): number => {
  const t = Math.log(usdToPoolPrice(usd)) / LOG_BASE;
  return pool.wethIsToken0 ? Math.floor(t) : Math.ceil(t);
};

export const usdToSqrtX96 = (usd: number): bigint => BigInt(Math.floor(Math.sqrt(usdToPoolPrice(usd)) * Q96));

/** zeroForOne for selling mWETH. */
export const sellWethZeroForOne = () => pool.wethIsToken0;

export const fmtUsd = (n: number, d = 2) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export const fmtToken = (wei: bigint | undefined, d = 2) =>
  wei === undefined ? "—" : (Number(wei) / 1e18).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export const short = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
