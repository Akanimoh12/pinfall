#!/usr/bin/env node
// Live end-to-end check on testnet, no browser needed:
// claim test tokens -> place a stop 3% under -> crash the pool 8% -> watch the count -> sold -> reset.
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(readFileSync(join(root, ".env"), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const d = JSON.parse(readFileSync(join(root, "contracts/deployments/unichain-sepolia.json"), "utf8"));
const RPC = env.UNICHAIN_SEPOLIA_RPC, PK = env.PRIVATE_KEY;
const sh = (c) => execSync(c, { encoding: "utf8" }).trim();
const call = (to, sig, ...a) => sh(`cast call --rpc-url ${RPC} -- ${to} "${sig}" ${a.join(" ")}`);
const send = (to, sig, ...a) => sh(`cast send --rpc-url ${RPC} --private-key ${PK} --json -- ${to} "${sig}" ${a.join(" ")}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// same math as frontend/src/lib/price.ts
const Q96 = 2 ** 96, w0 = d.wethIsToken0;
const pp = (usd) => (w0 ? usd : 1 / usd);
const usdToTick = (usd) => { const t = Math.log(pp(usd)) / Math.log(1.0001); return w0 ? Math.floor(t) : Math.ceil(t); };
const usdToSqrt = (usd) => BigInt(Math.floor(Math.sqrt(pp(usd)) * Q96)).toString();
const sqrtToUsd = (s) => { const p = (Number(BigInt(s)) / Q96) ** 2; return w0 ? p : 1 / p; };
const price = () => sqrtToUsd(call(d.book, "currentSqrtPriceX96()(uint160)").split(" ")[0]);

const me = sh(`cast wallet address ${PK}`);
console.log("wallet", me, "· price $" + price().toFixed(2));
try { send(d.faucet, "claim()"); console.log("✓ claimed test tokens"); } catch { console.log("· faucet cooling down, using existing balance"); }
send(d.mWETH, "approve(address,uint256)", d.book, "1000000000000000000000");
const p0 = price(), line = Math.round(p0 * 0.97), floor = Math.round(p0 * 0.8);
send(d.book, "placeStop(bool,uint128,int24,uint32,uint160)", String(w0), "1000000000000000000", String(usdToTick(line)), "3", usdToSqrt(floor));
const id = BigInt(call(d.book, "nextId()(uint256)").split(" ")[0]) - 1n;
console.log(`✓ stop #${id}: sell 1 mWETH if under $${line} for 3s, floor $${floor}`);
await sleep(6000); // let the referee see the stop
send(d.ringmaster, "drop(uint256)", "800");
console.log("✓ crashed the pool 8% → $" + price().toFixed(2) + ". Counting…");
const t0 = Date.now();
for (;;) {
  const s = call(d.book, "getStop(uint256)((address,bool,uint8,uint32,int24,uint64,uint64,uint128,uint160))", String(id));
  const f = s.replace(/[()]/g, "").split(",").map((x) => x.trim().split(" ")[0]);
  const status = Number(f[2]), armedAt = Number(f[6]);
  process.stdout.write(`\r  ${((Date.now() - t0) / 1000).toFixed(0)}s · status ${["-", "open", "SOLD", "returned"][status]} · ${armedAt ? "armed at " + armedAt : "not armed yet"}   `);
  if (status > 1) break;
  if (Date.now() - t0 > Number(process.env.SMOKE_TIMEOUT_MS || 120000)) { console.log("\n✗ no sale in time. Run `make status` (funding? debt?)."); process.exit(1); }
  await sleep(2000);
}
console.log("\n✓ PINNED. Full loop worked: Unichain event → Reactive → callback → swap.");
send(d.ringmaster, "reset()");
console.log("✓ price reset to $" + price().toFixed(2));
