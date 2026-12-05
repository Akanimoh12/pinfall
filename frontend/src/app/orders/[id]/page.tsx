"use client";

import { use, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { decodeEventLog, type Address, type Log } from "viem";
import { addr, chain, deployed, links, pool } from "@/config";
import { bookAbi } from "@/abi";
import { useTx } from "@/lib/hooks";
import { fmtToken, fmtUsd, tickToUsd } from "@/lib/price";

type Stop = { owner: Address; status: number; holdSecs: number; triggerTick: number; placedAt: bigint; armedAt: bigint; amountIn: bigint; floorSqrtPriceX96: bigint };
type Ev = { name: string; title: string; hash: string; block: bigint; time?: number; hot?: boolean };

const TITLES: Record<string, (a: Record<string, unknown>) => string> = {
  StopPlaced: () => "Stop placed",
  Armed: (a) => `Price crossed the line · count starts (${fmtUsd(tickToUsd(Number(a.tick)))})`,
  KickedOut: (a) => `Kick-out · back over the line (${fmtUsd(tickToUsd(Number(a.tick)))})`,
  Pinned: (a) => `Pinned · sold ${fmtToken(a.amountIn as bigint)} mWETH for ${fmtToken(a.amountOut as bigint)} mUSDC`,
  Floored: () => "Price fell past your floor · tokens returned",
  StopCancelled: () => "Cancelled · tokens returned",
};

export default function Match({ params }: { params: Promise<{ id: string }> }) {
  const { id: idStr } = use(params);
  const id = BigInt(idStr);
  const { address } = useAccount();
  const client = usePublicClient({ chainId: chain.id });
  const tx = useTx();
  const [now, setNow] = useState(() => Date.now() / 1000);
  const [events, setEvents] = useState<Ev[]>([]);
  const lastBlock = useRef<bigint>(0n);
  const times = useRef(new Map<bigint, number>());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), 200);
    return () => clearInterval(t);
  }, []);

  const q = useReadContract({
    address: addr.book, abi: bookAbi, functionName: "getStop", args: [id], chainId: chain.id,
    query: { enabled: deployed, refetchInterval: 1000 },
  });
  const s = q.data as unknown as Stop | undefined;

  // Timeline: read the book's logs for this stop, then keep polling for new ones.
  useEffect(() => {
    if (!client || !deployed || !s || s.placedAt === 0n) return;
    let stop = false;
    const idTopic = `0x${id.toString(16).padStart(64, "0")}` as const;
    async function pull() {
      const latest = await client!.getBlockNumber();
      if (lastBlock.current === 0n) {
        const ago = BigInt(Math.max(0, Math.floor(Date.now() / 1000) - Number(s!.placedAt))) + 120n; // ~1s blocks
        lastBlock.current = latest > ago ? latest - ago : pool.deployBlock;
        if (lastBlock.current < pool.deployBlock) lastBlock.current = pool.deployBlock;
      }
      const found: Ev[] = [];
      // Unichain's public RPC rejects eth_getLogs ranges over 1,000 blocks.
      for (let from = lastBlock.current; from <= latest && !stop; from += 1000n) {
        const to = from + 999n > latest ? latest : from + 999n;
        const logs: Log[] = await client!.request({
          method: "eth_getLogs",
          params: [{ address: addr.book, fromBlock: `0x${from.toString(16)}`, toBlock: `0x${to.toString(16)}`, topics: [null, idTopic] }],
        } as never);
        for (const l of logs) {
          try {
            const ev = decodeEventLog({ abi: bookAbi, data: l.data, topics: l.topics as never });
            const make = TITLES[ev.eventName];
            if (!make) continue;
            const block = BigInt(l.blockNumber as unknown as string);
            if (!times.current.has(block)) {
              const b = await client!.getBlock({ blockNumber: block });
              times.current.set(block, Number(b.timestamp));
            }
            found.push({ name: ev.eventName, title: make(ev.args as Record<string, unknown>), hash: l.transactionHash as string, block, time: times.current.get(block), hot: ev.eventName === "Pinned" });
          } catch {}
        }
      }
      lastBlock.current = latest + 1n;
      if (found.length && !stop) setEvents((e) => [...e, ...found.filter((f) => !e.some((x) => x.hash === f.hash && x.name === f.name))]);
    }
    pull().catch(() => {});
    const t = setInterval(() => pull().catch(() => {}), 2000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [client, s?.placedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const armedAt = s ? Number(s.armedAt) : 0;
  const hold = s?.holdSecs ?? 3;
  const elapsed = armedAt ? Math.max(0, now - armedAt) : 0;
  const count = armedAt ? Math.min(3, Math.floor((elapsed / hold) * 3)) : 0;
  const sold = s?.status === 2;
  const closed = s?.status === 3;
  const big = sold ? "SOLD" : closed ? "OUT" : armedAt ? String(count) : "—";
  const bigLine = sold
    ? "Held for the full count. You're out."
    : closed
      ? "Tokens are back in your wallet."
      : armedAt
        ? `Below your line · ${elapsed.toFixed(1)}s of ${hold}s`
        : "Above your line. Watching.";
  const pill = sold ? "PINNED" : closed ? "CLOSED" : armedAt ? "COUNTING" : "WATCHING";
  const placed = events.find((e) => e.name === "StopPlaced");
  const pinned = events.find((e) => e.name === "Pinned");
  const armedEv = [...events].reverse().find((e) => e.name === "Armed");
  const latency = pinned?.time && armedEv?.time ? `${pinned.time - armedEv.time}s` : "—";

  async function cancel() {
    await tx.send({ address: addr.book, abi: bookAbi, functionName: "cancelStop", args: [id], label: "Cancel stop" });
    q.refetch();
  }

  if (!deployed) return <main className="mx-auto max-w-[1280px] px-8 py-16 text-dust">Deploy the contracts first.</main>;

  return (
    <main className="mx-auto grid max-w-[1280px] items-start gap-6 px-5 pb-16 pt-10 md:px-8 lg:grid-cols-2">
      <section className={`flex flex-col gap-6 rounded-[28px] border bg-panel p-8 transition-colors ${armedAt || sold ? "border-copper" : "border-line"}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-[13px] tracking-[0.14em] text-dust">STOP #{idStr} · {s ? fmtToken(s.amountIn) : "—"} mWETH</div>
          <div className={`flex items-center gap-2 rounded-full px-3 py-2 font-mono text-[12px] tracking-[0.1em] ${sold ? "bg-copper text-ink" : "bg-panel2 text-copper"}`}>
            <span className="h-[7px] w-[7px] animate-pulseDot rounded-full bg-current" />
            {pill}
          </div>
        </div>
        <div className="flex flex-col items-center gap-1.5 py-6">
          <AnimatePresence mode="popLayout">
            <motion.div
              key={big}
              initial={{ scale: 1.35, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 18 }}
              className={`font-display text-[clamp(120px,16vw,220px)] leading-[0.9] ${armedAt || sold ? "text-copper" : ""}`}
            >
              {big}
            </motion.div>
          </AnimatePresence>
          <div className="text-center text-xl text-sand">{bigLine}</div>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`h-2.5 rounded-full transition-colors ${n <= (sold ? 3 : count) ? "bg-copper" : "bg-line"}`} />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3 border-t border-line pt-5">
          <div className="flex flex-col gap-1"><span className="text-[13px] text-mute">Line</span><span className="font-mono text-xl font-bold">{s ? fmtUsd(tickToUsd(s.triggerTick), 0) : "—"}</span></div>
          <div className="flex flex-col gap-1"><span className="text-[13px] text-mute">Count</span><span className="font-mono text-xl font-bold">{hold}s</span></div>
          <div className="flex flex-col gap-1"><span className="text-[13px] text-mute">Floor</span><span className="font-mono text-xl font-bold">{s ? fmtUsd(((Number(s.floorSqrtPriceX96) / 2 ** 96) ** 2) ** (pool.wethIsToken0 ? 1 : -1), 0) : "—"}</span></div>
        </div>
        {s?.status === 1 && address?.toLowerCase() === s.owner.toLowerCase() && (
          <button disabled={tx.busy} onClick={() => cancel().catch(() => {})} className="btn-ghost self-start px-6 py-3.5">Cancel stop</button>
        )}
        {tx.status && <div className="font-mono text-sm text-copper">{tx.status}</div>}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="h-display text-[44px] leading-none">The match</h1>
          <div className="font-mono text-[13px] text-dust">count start → sold in <span className="text-copper">{latency}</span></div>
        </div>
        <ol className="flex flex-col gap-2.5">
          <AnimatePresence>
            {events.map((e) => (
              <motion.li
                key={e.hash + e.name}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                className={`grid grid-cols-[28px_1fr_auto] items-center gap-3.5 rounded-2xl border px-4 py-4 ${e.hot ? "border-copper bg-copper text-ink" : "border-line bg-panel"}`}
              >
                <span className={`h-3.5 w-3.5 justify-self-center rounded-full ${e.hot ? "bg-ink" : "bg-copper"}`} />
                <span className="flex flex-col gap-0.5">
                  <b>{e.title}</b>
                  <span className={`text-[13px] ${e.hot ? "text-[#3A2213]" : "text-mute"}`}>Unichain · {e.time ? new Date(e.time * 1000).toLocaleTimeString() : `block ${e.block}`}</span>
                </span>
                <a href={links.uniscanTx(e.hash)} target="_blank" rel="noreferrer" className="font-mono text-[13px]">{e.hash.slice(0, 6)}…{e.hash.slice(-4)} ↗</a>
              </motion.li>
            ))}
          </AnimatePresence>
          {!placed && <li className="px-1 text-dust">Loading the match…</li>}
        </ol>
        <a href={links.reactscanAddr(addr.reactive)} target="_blank" rel="noreferrer" className="card flex items-center justify-between gap-3 px-5 py-4 text-sm hover:border-copper">
          <span>See the referee&apos;s reactive transactions on Reactive Lasna</span>
          <span className="font-mono text-copper">REACTSCAN ↗</span>
        </a>
      </section>
    </main>
  );
}
