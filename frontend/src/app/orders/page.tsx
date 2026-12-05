"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import type { Address } from "viem";
import { addr, chain, deployed } from "@/config";
import { bookAbi } from "@/abi";
import { fmtToken, fmtUsd, tickToUsd } from "@/lib/price";

type Stop = { status: number; holdSecs: number; triggerTick: number; armedAt: bigint; amountIn: bigint };

function badge(s: Stop) {
  if (s.status === 2) return { t: "PINNED · SOLD", c: "bg-copper text-ink" };
  if (s.status === 3) return { t: "CANCELLED / RETURNED", c: "bg-panel2 text-mute" };
  if (s.armedAt > 0n) return { t: "COUNTING…", c: "bg-copper text-ink" };
  return { t: "WATCHING", c: "bg-panel2 text-copper" };
}

export default function Orders() {
  const { address, isConnected } = useAccount();
  const [tab, setTab] = useState<"live" | "done">("live");
  const ids = useReadContract({
    address: addr.book, abi: bookAbi, functionName: "stopsOf", args: [address as Address], chainId: chain.id,
    query: { enabled: deployed && !!address, refetchInterval: 4000 },
  });
  const idList = [...((ids.data as bigint[] | undefined) ?? [])].reverse();
  const stops = useReadContracts({
    contracts: idList.map((id) => ({ address: addr.book, abi: bookAbi, functionName: "getStop", args: [id], chainId: chain.id })),
    query: { enabled: idList.length > 0, refetchInterval: 2000 },
  });
  const rows = idList
    .map((id, k) => ({ id, s: stops.data?.[k]?.result as unknown as Stop | undefined }))
    .filter((r) => r.s && (tab === "live" ? r.s.status === 1 : r.s.status > 1));
  const all = idList.map((id, k) => stops.data?.[k]?.result as unknown as Stop | undefined).filter(Boolean) as Stop[];
  const openN = all.filter((s) => s.status === 1).length;
  const soldN = all.filter((s) => s.status === 2).length;

  return (
    <main className="mx-auto flex max-w-[1280px] flex-col gap-7 px-5 pb-16 pt-12 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <h1 className="h-display text-[clamp(44px,5vw,68px)] leading-none">Your corner.</h1>
        <div className="flex gap-2 rounded-full border border-line bg-panel p-1.5">
          {(["live", "done"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-full px-5 py-3 font-semibold ${tab === t ? "bg-copper text-ink" : "text-dust"}`}>
              {t === "live" ? "In the ring" : "Finished"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { n: openN, d: "Stops in the ring" },
          { n: all.length, d: "Stops placed" },
          { n: soldN, d: "Real drops, sold" },
        ].map((x, k) => (
          <div key={k} className="card flex flex-col gap-1.5 p-6">
            <span className={`font-display text-[52px] leading-none ${k === 2 ? "text-copper" : ""}`}>{x.n}</span>
            <span className="text-dust">{x.d}</span>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-3xl border border-line">
        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[1.2fr_1fr_1fr_.7fr_1.6fr_32px] gap-4 border-b border-line px-6 py-4 font-mono text-[12px] tracking-[0.12em] text-mute">
              <span>STOP</span><span>SIZE</span><span>LINE</span><span>COUNT</span><span>STATUS</span><span />
            </div>
            {!isConnected && <div className="px-6 py-10 text-dust">Connect your wallet to see your stops.</div>}
            {isConnected && rows.length === 0 && (
              <div className="px-6 py-10 text-dust">
                Nothing here yet. <Link href="/new" className="text-copper">Set a stop →</Link>
              </div>
            )}
            {rows.map(({ id, s }) => {
              const b = badge(s!);
              return (
                <Link key={id.toString()} href={`/orders/${id}`} className="grid grid-cols-[1.2fr_1fr_1fr_.7fr_1.6fr_32px] items-center gap-4 border-b border-line px-6 py-5 transition-all hover:translate-x-1 hover:bg-panel2">
                  <span className="flex flex-col"><b>mWETH → mUSDC</b><span className="font-mono text-xs text-mute">#{id.toString()}</span></span>
                  <span className="font-mono font-semibold">{fmtToken(s!.amountIn)}</span>
                  <span className="font-mono font-semibold">{fmtUsd(tickToUsd(s!.triggerTick), 0)}</span>
                  <span className="font-mono font-semibold">{s!.holdSecs}s</span>
                  <span className={`justify-self-start rounded-full px-3 py-2 font-mono text-[12px] font-semibold tracking-[0.08em] ${b.c}`}>{b.t}</span>
                  <span className="text-mute">›</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
