"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { decodeEventLog, parseEther } from "viem";
import { addr, deployed } from "@/config";
import { bookAbi, tokenAbi } from "@/abi";
import { useAllowance, useBalances, usePoolPrice, useTx } from "@/lib/hooks";
import { fmtToken, fmtUsd, sellWethZeroForOne, usdToSqrtX96, usdToTick } from "@/lib/price";

const COUNTS = [3, 5, 10];

export default function NewStop() {
  const router = useRouter();
  const { isConnected } = useAccount();
  const { usd } = usePoolPrice();
  const { weth } = useBalances();
  const allowance = useAllowance(addr.weth, addr.book);
  const tx = useTx();

  const [amount, setAmount] = useState("1");
  const [line, setLine] = useState("");
  const [floor, setFloor] = useState("");
  const [count, setCount] = useState(3);

  // Sensible defaults once the price loads: line 3% under, floor 20% under.
  useEffect(() => {
    if (usd && !line) {
      setLine(String(Math.round(usd * 0.97)));
      setFloor(String(Math.round(usd * 0.8)));
    }
  }, [usd, line]);

  const amt = Number(amount), ln = Number(line), fl = Number(floor);
  const problem = useMemo(() => {
    if (!deployed) return "Contracts aren't deployed yet.";
    if (!isConnected) return "Connect your wallet.";
    if (!(amt > 0)) return "Enter an amount.";
    if (weth !== undefined && parseEther(amount || "0") > weth) return "Not enough mWETH. Grab some at the faucet.";
    if (!(ln > 0)) return "Set your line.";
    if (usd && ln >= usd) return "Your line must be under today's price.";
    if (!(fl > 0) || fl >= ln) return "The floor must be under your line.";
    return "";
  }, [amt, amount, ln, fl, usd, weth, isConnected]);

  async function place() {
    const wei = parseEther(amount);
    if (((allowance.data as bigint | undefined) ?? 0n) < wei) {
      await tx.send({ address: addr.weth, abi: tokenAbi, functionName: "approve", args: [addr.book, wei * 1000n], label: "Approve mWETH" });
      await allowance.refetch();
    }
    const receipt = await tx.send({
      address: addr.book,
      abi: bookAbi,
      functionName: "placeStop",
      args: [sellWethZeroForOne(), wei, usdToTick(ln), count, usdToSqrtX96(fl)],
      label: "Place stop",
    });
    for (const log of receipt.logs) {
      try {
        const ev = decodeEventLog({ abi: bookAbi, data: log.data, topics: log.topics });
        if (ev.eventName === "StopPlaced") return router.push(`/orders/${(ev.args as { id: bigint }).id}`);
      } catch {}
    }
    router.push("/orders");
  }

  const chips = [3, 5, 10].map((p) => (usd ? Math.round(usd * (1 - p / 100)) : 0));

  return (
    <main className="mx-auto grid max-w-[1280px] items-start gap-8 px-5 pb-16 pt-12 md:px-8 lg:grid-cols-2">
      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="kicker">New stop</div>
          <h1 className="h-display text-[clamp(44px,5vw,64px)] leading-none">Set the rules.</h1>
        </div>

        <div className="card flex flex-col gap-3 p-6">
          <div className="flex justify-between text-sm text-dust">
            <label htmlFor="amt">Sell</label>
            <span>Balance {fmtToken(weth)} mWETH · <a href="/faucet" className="text-copper">Get test tokens</a></span>
          </div>
          <div className="flex items-center gap-3">
            <input id="amt" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="min-w-0 flex-1 bg-transparent font-display text-[44px] outline-none" />
            <span className="rounded-full bg-panel2 px-4 py-2.5 font-bold">mWETH</span>
          </div>
          <div className="text-sm text-dust">for mUSDC · now <span className="font-mono text-cream">{usd ? fmtUsd(usd) : "—"}</span></div>
        </div>

        <div className="card flex flex-col gap-3.5 p-6">
          <label htmlFor="line" className="text-sm text-dust">Your line</label>
          <div className="flex items-center gap-1 font-display text-[44px]">
            <span className="text-copper">$</span>
            <input id="line" value={line} onChange={(e) => setLine(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="min-w-0 flex-1 bg-transparent outline-none" />
          </div>
          <div className="flex flex-wrap gap-2">
            {chips.map((v, k) => (
              <button key={k} onClick={() => setLine(String(v))} className={`rounded-full border border-edge px-4 py-2.5 text-sm font-semibold ${Number(line) === v ? "bg-copper text-ink" : "bg-panel2"}`}>
                -{[3, 5, 10][k]}%
              </button>
            ))}
          </div>
        </div>

        <div className="card flex flex-col gap-3.5 p-6">
          <div className="text-sm text-dust">The count · time below your line</div>
          <div className="grid grid-cols-3 gap-2.5">
            {COUNTS.map((c) => (
              <button key={c} onClick={() => setCount(c)} className={`rounded-2xl border-[1.5px] py-4 font-display text-[34px] transition-all ${count === c ? "border-copper bg-copper text-ink" : "border-edge"}`}>
                {c}s
              </button>
            ))}
          </div>
        </div>

        <div className="card flex flex-wrap items-center justify-between gap-3 p-6">
          <label htmlFor="floor" className="text-sm text-dust">Never sell below</label>
          <div className="flex items-center gap-1 font-display text-[28px]">
            <span className="text-mute">$</span>
            <input id="floor" value={floor} onChange={(e) => setFloor(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="w-36 bg-transparent text-right outline-none" />
          </div>
        </div>
      </section>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
        <div className="overflow-hidden rounded-3xl border border-edge bg-panel">
          <svg viewBox="0 0 600 300" role="img" aria-label="Preview: your line under the price, with the count" className="block h-auto w-full bg-[#170F0B]">
            <rect x="0" y="170" width="600" height="130" fill="#22150E" />
            <line x1="0" y1="170" x2="600" y2="170" stroke="#E39A5B" strokeWidth="2" strokeDasharray="8 6" />
            <polyline points="20,90 70,100 120,84 170,110 220,96 270,120 320,104 370,150 420,196 470,214 520,206 580,218" fill="none" stroke="#F3E6D8" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
            <rect x="420" y="232" width={16 * count} height="10" rx="5" fill="#E39A5B" />
            <text x="420" y="268" fill="#E39A5B" fontFamily="JetBrains Mono, monospace" fontSize="14">HOLD {count}s → SELL</text>
            <text x="16" y="160" fill="#E39A5B" fontFamily="JetBrains Mono, monospace" fontSize="14">${line || "—"}</text>
          </svg>
          <div className="flex flex-col gap-2.5 p-6">
            <div className="text-sm text-dust">In plain words</div>
            <p className="text-[22px] font-semibold leading-snug">
              If mWETH stays under <span className="text-copper">${line || "—"}</span> for <span className="text-copper">{count} seconds</span>, sell {amount || "0"} mWETH. Never below ${floor || "—"}.
            </p>
          </div>
        </div>
        <button disabled={!!problem || tx.busy} onClick={() => place().catch(() => {})} className="btn-copper py-5 text-lg">
          {tx.busy ? "Working…" : "Place stop"}
        </button>
        <div className="text-center text-sm text-mute">{tx.status || problem || "Cancel any time. Your tokens come straight back."}</div>
      </aside>
    </main>
  );
}
