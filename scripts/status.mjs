#!/usr/bin/env node
// Quick health check: funding, debts and the live pool tick.
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env"), "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => l.split(/=(.*)/s).slice(0, 2)),
);
const uni = JSON.parse(readFileSync(join(root, "contracts/deployments/unichain-sepolia.json"), "utf8"));
const rnk = JSON.parse(readFileSync(join(root, "contracts/deployments/lasna.json"), "utf8"));
const cast = (args, rpc) => execSync(`cast ${args} --rpc-url ${rpc}`, { encoding: "utf8" }).trim();
const U = env.UNICHAIN_SEPOLIA_RPC, R = env.REACTIVE_RPC;
const ether = (wei) => (Number(BigInt(wei)) / 1e18).toFixed(5);

console.log("Book ETH (pays callbacks):     ", ether(cast(`balance ${uni.book}`, U)), "ETH");
console.log("Book callback debt:            ", ether(BigInt(cast(`call ${uni.callbackProxy} "debt(address)(uint256)" ${uni.book}`, U).split(" ")[0])), "ETH");
console.log("Reactive lREACT (pays events): ", ether(cast(`balance ${rnk.reactive}`, R)), "lREACT");
console.log("Reactive debt:                 ", ether(BigInt(cast(`call 0x8888888888888888888888888888888888888888 "debt(address)(uint256)" ${rnk.reactive}`, R).split(" ")[0])), "lREACT");
console.log("Pool tick (book):              ", cast(`call ${uni.book} "currentTick()(int24)"`, U));
console.log("Reactive sees tick / cron:     ", cast(`call ${rnk.reactive} "lastTick()(int24)"`, R), "/", cast(`call ${rnk.reactive} "cronCount()(uint64)"`, R));
console.log("Reactive open stops:           ", cast(`call ${rnk.reactive} "openCount()(uint256)"`, R));
