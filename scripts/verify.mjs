#!/usr/bin/env node
// Verifies every Pinfall contract on Sourcify (no API key needed).
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const uni = JSON.parse(readFileSync(join(root, "contracts/deployments/unichain-sepolia.json"), "utf8"));
const rnk = JSON.parse(readFileSync(join(root, "contracts/deployments/lasna.json"), "utf8"));

const jobs = [
  [1301, uni.mWETH, "src/tokens/MockToken.sol:MockToken"],
  [1301, uni.mUSDC, "src/tokens/MockToken.sol:MockToken"],
  [1301, uni.faucet, "src/PinfallFaucet.sol:PinfallFaucet"],
  [1301, uni.ringmaster, "src/Ringmaster.sol:Ringmaster"],
  [1301, uni.book, "src/PinfallBook.sol:PinfallBook"],
  [5318007, rnk.reactive, "src/PinfallReactive.sol:PinfallReactive"],
];
for (const [chain, addr, id] of jobs) {
  const cmd = `forge verify-contract --verifier sourcify --chain-id ${chain} ${addr} ${id}`;
  console.log(`\n→ ${id} on ${chain}`);
  try {
    execSync(cmd, { cwd: join(root, "contracts"), stdio: "inherit" });
  } catch {
    console.log("  (not verified: check the explorer, or retry in a minute)");
  }
}
