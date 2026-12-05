#!/usr/bin/env node
// Copies deployed addresses into the web app and the README contracts table.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const uniPath = join(root, "contracts/deployments/unichain-sepolia.json");
const rnkPath = join(root, "contracts/deployments/lasna.json");
if (!existsSync(uniPath) || !existsSync(rnkPath)) {
  console.error("Missing deployments. Run `make deploy-unichain` and `make deploy-reactive` first.");
  process.exit(1);
}
const uni = JSON.parse(readFileSync(uniPath, "utf8"));
const rnk = JSON.parse(readFileSync(rnkPath, "utf8"));

const config = {
  deployed: true,
  unichain: {
    chainId: Number(uni.chainId),
    poolManager: uni.poolManager,
    callbackProxy: uni.callbackProxy,
    mWETH: uni.mWETH,
    mUSDC: uni.mUSDC,
    wethIsToken0: Boolean(uni.wethIsToken0),
    poolId: uni.poolId,
    fee: Number(uni.fee),
    tickSpacing: Number(uni.tickSpacing),
    homeSqrtPriceX96: String(uni.homeSqrtPriceX96),
    faucet: uni.faucet,
    ringmaster: uni.ringmaster,
    book: uni.book,
    deployBlock: Number(uni.deployBlock),
  },
  lasna: { chainId: Number(rnk.chainId), reactive: rnk.reactive },
};
writeFileSync(join(root, "frontend/src/config/deployments.json"), JSON.stringify(config, null, 2) + "\n");

const U = "https://sepolia.uniscan.xyz/address/";
const R = "https://lasna.reactscan.net/address/";
const row = (name, chain, addr, base, what) => `| ${name} | ${chain} | [\`${addr}\`](${base}${addr}) | ${what} |`;
const table = [
  "| Contract | Chain | Address | What it does |",
  "|---|---|---|---|",
  row("PinfallBook", "Unichain Sepolia", uni.book, U, "Holds stops, arms / disarms, sells after the count"),
  row("PinfallReactive", "Reactive Lasna", rnk.reactive, R, "Watches the pool, counts on cron, calls the book"),
  row("Ringmaster", "Unichain Sepolia", uni.ringmaster, U, "Arena: makes wicks and crashes on the demo pool"),
  row("PinfallFaucet", "Unichain Sepolia", uni.faucet, U, "Free mWETH + mUSDC, once an hour"),
  row("mWETH", "Unichain Sepolia", uni.mWETH, U, "Test token"),
  row("mUSDC", "Unichain Sepolia", uni.mUSDC, U, "Test token"),
  row("PoolManager (Uniswap v4)", "Unichain Sepolia", uni.poolManager, U, "Official v4 singleton"),
  `| Pool ID | Unichain Sepolia | \`${uni.poolId}\` | mWETH / mUSDC · 0.30% · tick spacing 60 |`,
].join("\n");

const readmePath = join(root, "README.md");
const readme = readFileSync(readmePath, "utf8");
const next = readme.replace(/<!-- CONTRACTS:START -->[\s\S]*<!-- CONTRACTS:END -->/, `<!-- CONTRACTS:START -->\n${table}\n<!-- CONTRACTS:END -->`);
writeFileSync(readmePath, next);
console.log("Synced: frontend/src/config/deployments.json and README contracts table.");
