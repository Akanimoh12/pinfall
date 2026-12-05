"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import type { Address } from "viem";
import { PriceChart } from "@/components/PriceChart";
import { CountDots } from "@/components/CountDots";
import { addr, chain, deployed, links } from "@/config";
import { bookAbi, ringmasterAbi } from "@/abi";
import { usePoolPrice, useTx } from "@/lib/hooks";
import { fmtUsd, tickToUsd } from "@/lib/price";

// ------------------------------------------------------------------ replay (no wallet needed)
const SERIES = {
  wick: [104, 103.4, 104.1, 103.6, 94.8, 103.2, 104.2, 104.8, 104.3, 105.1, 104.9, 105.4],
  crash: [104, 103.4, 104.1, 103.6, 99.1, 97.6, 96.4, 96.9, 96.2, 95.9, 96.4, 96.1],
  idle: [104, 103.4, 104.1, 103.6],
};

function Replay() {
  const [scen, setScen] = useState<"wick" | "crash" | null>(null);
  const [t, setT] = useState(0);
  const iv = useRef<ReturnType<typeof setInterval>>(undefined);
  const all = scen ? SERIES[scen] : SERIES.idle;
  const s = scen ? all.slice(0, t) : all;

  function run(k: "wick" | "crash") {
    clearInterval(iv.current);
    setScen(k);
    setT(2);
    iv.current = setInterval(() => setT((x) => (x >= SERIES[k].length ? x : x + 1)), 650);
  }
  useEffect(() => () => clearInterval(iv.current), []);

  const touchIdx = s.findIndex((v) => v < 100);
  let run_ = 0, maxRun = 0, pinIdx = -1;
  s.forEach((v, i) => {
    run_ = v < 100 ? run_ + 1 : 0;
    maxRun = Math.max(maxRun, run_);
    if (run_ === 3 && pinIdx < 0) pinIdx = i;
  });
  const below = s.length > 0 && s[s.length - 1] < 100;
  const live = below ? Math.min(run_, 3) : 0;
  const done = !!scen && t >= all.length;
  const last = s[s.length - 1];

  const pinStatus = pinIdx >= 0 ? `PINNED · SOLD AT ${fmtUsd(s[pinIdx])}` : live ? `COUNT ${live}…` : maxRun ? "KICK-OUT · STILL IN" : "WATCHING";
  const touchStatus = touchIdx >= 0 ? `SOLD AT ${fmtUsd(s[touchIdx])}` : "WATCHING";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-3">
        <button onClick={() => run("wick")} className="btn-copper px-6 py-4">Throw a wick</button>
        <button onClick={() => run("crash")} className="btn-cream px-6 py-4">Real crash</button>
        <button onClick={() => { clearInterval(iv.current); setScen(null); setT(0); }} className="btn-ghost px-6 py-4">Reset</button>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {[
          { name: "Touch stop", status: touchStatus, marker: touchIdx, hot: false, lit: 0, note: touchIdx >= 0 ? "Sold the first touch." : "Sells the first touch." },
          { name: "Pinfall", status: pinStatus, marker: pinIdx, hot: pinIdx >= 0 || maxRun > 0, lit: pinIdx >= 0 ? 3 : live, note: pinIdx >= 0 ? "Held for three. Out." : "Needs 3 seconds below." },
        ].map((p) => (
          <section key={p.name} className={`flex flex-col gap-4 rounded-3xl border bg-panel p-6 transition-colors ${p.hot ? "border-copper" : "border-line"}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[22px] font-bold">{p.name}</h2>
              <span className={`rounded-full px-3 py-2 font-mono text-[12px] tracking-[0.1em] ${p.name === "Pinfall" && pinIdx >= 0 ? "bg-copper text-ink" : "bg-panel2 text-cream"}`}>{p.status}</span>
            </div>
            <PriceChart values={s} line={100} min={92} max={108} marker={p.marker} markerColor={p.name === "Pinfall" ? "#E39A5B" : "#B8A08C"} label={`${p.name} replay chart`} />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <CountDots lit={p.lit} />
              <span className="text-[15px] text-dust">{p.note}</span>
            </div>
          </section>
        ))}
      </div>
      <AnimatePresence>
        {done && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-copper px-8 py-7 text-ink">
            <div className="h-display text-[clamp(28px,3.4vw,44px)] leading-none">
              {scen === "wick" ? `Wick. Touch stop sold ${fmtUsd(last - s[touchIdx])} too low.` : "Real drop. Pinfall counted three and got out."}
            </div>
            <Link href="/new" className="btn bg-ink px-7 py-4 text-cream">Set a real one</Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ live on testnet
type Stop = { owner: Address; zeroForOne: boolean; status: number; holdSecs: number; triggerTick: number; armedAt: bigint; amountIn: bigint };

function Live() {
  const { address, isConnected } = useAccount();
  const { usd } = usePoolPrice();
  const tx = useTx();
  const [hist, setHist] = useState<number[]>([]);
  const [now, setNow] = useState(() => Date.now() / 1000);
  const [phase, setPhase] = useState<string>("");

  useEffect(() => {
    if (usd === undefined) return;
    setHist((h) => [...h.slice(-39), usd]);
  }, [usd]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), 250);
    return () => clearInterval(t);
  }, []);

  const ids = useReadContract({
    address: addr.book, abi: bookAbi, functionName: "stopsOf", args: [address as Address], chainId: chain.id,
    query: { enabled: deployed && !!address, refetchInterval: 3000 },
  });
  const idList = ((ids.data as bigint[] | undefined) ?? []).slice(-12);
  const stops = useReadContracts({
    contracts: idList.map((id) => ({ address: addr.book, abi: bookAbi, functionName: "getStop", args: [id], chainId: chain.id })),
    query: { enabled: idList.length > 0, refetchInterval: 1000 },
  });
  const open = useMemo(() => {
    const list = (stops.data ?? []).map((r, k) => ({ id: idList[k], s: r.result as unknown as Stop | undefined }));
    return list.filter((x) => x.s && x.s.status === 1).pop();
  }, [stops.data, idList]);

  const lineUsd = open?.s ? tickToUsd(open.s.triggerTick) : undefined;
  const armedAt = open?.s ? Number(open.s.armedAt) : 0;
  const hold = open?.s?.holdSecs ?? 3;
  const elapsed = armedAt ? Math.max(0, now - armedAt) : 0;
  const lit = armedAt ? Math.min(3, Math.floor((elapsed / hold) * 3)) : 0;

  const min = Math.min(...(hist.length ? hist : [0]), lineUsd ?? Infinity) * 0.97;
  const max = Math.max(...(hist.length ? hist : [1]), lineUsd ?? 0) * 1.03;

  async function wick() {
    setPhase("Dropping 8%…");
    await tx.send({ address: addr.ringmaster, abi: ringmasterAbi, functionName: "drop", args: [800n], label: "Wick down" });
    setPhase("Down. Bouncing back in a second…");
    await new Promise((r) => setTimeout(r, 1200));
    await tx.send({ address: addr.ringmaster, abi: ringmasterAbi, functionName: "bounce", label: "Bounce back" });
    setPhase("Bounced. Watch your stop: kick-out, still in.");
  }
  async function crash() {
    setPhase("Crashing 8% and staying down…");
    await tx.send({ address: addr.ringmaster, abi: ringmasterAbi, functionName: "drop", args: [800n], label: "Crash" });
    setPhase("Down and staying down. Watch the count.");
  }
  async function reset() {
    await tx.send({ address: addr.ringmaster, abi: ringmasterAbi, functionName: "reset", label: "Reset price" });
    setPhase("Price back home.");
  }

  if (!deployed) return <p className="text-dust">Deploy the contracts to use live mode. The replay works without them.</p>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={!isConnected || tx.busy} onClick={() => wick().catch(() => setPhase(""))} className="btn-copper px-6 py-4">Throw a wick</button>
        <button disabled={!isConnected || tx.busy} onClick={() => crash().catch(() => setPhase(""))} className="btn-cream px-6 py-4">Real crash</button>
        <button disabled={!isConnected || tx.busy} onClick={() => reset().catch(() => {})} className="btn-ghost px-6 py-4">Reset price</button>
        {!isConnected && <span className="text-dust">Connect a wallet to move the pool.</span>}
      </div>
      {(phase || tx.status) && <div className="font-mono text-sm text-copper">{phase || tx.status}</div>}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card flex flex-col gap-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[22px] font-bold">mWETH · live pool</h2>
            <span className="font-mono text-lg">{usd ? fmtUsd(usd) : "—"}</span>
          </div>
          <PriceChart values={hist} line={lineUsd ?? (usd ? Math.round(usd * 0.97) : 100)} min={min} max={max} slots={40} label="Live mWETH price on Unichain Sepolia" />
          <div className="text-sm text-mute">Updates every second from the Uniswap v4 pool.</div>
        </section>
        <section className={`flex flex-col gap-5 rounded-3xl border bg-panel p-6 ${armedAt ? "border-copper" : "border-line"}`}>
          <h2 className="text-[22px] font-bold">Your stop</h2>
          {!open ? (
            <div className="flex flex-col gap-4 text-dust">
              <p>No open stop yet. Set one a little under the price, then throw a wick.</p>
              <Link href="/new" className="btn-copper self-start px-6 py-3">New stop</Link>
            </div>
          ) : (
            <>
              <div className="font-mono text-sm text-dust">STOP #{open.id.toString()} · LINE {lineUsd ? fmtUsd(lineUsd) : ""} · {hold}s</div>
              <div className="h-display text-[88px] leading-none text-copper">{armedAt ? (lit >= 3 ? "3" : String(lit)) : "—"}</div>
              <div className="text-sand">{armedAt ? `Below the line for ${elapsed.toFixed(1)}s of ${hold}s` : "Above the line. Watching."}</div>
              <div className="h-2.5 overflow-hidden rounded-full bg-line">
                <motion.div className="h-full bg-copper" animate={{ width: `${Math.min(100, (elapsed / hold) * 100)}%` }} transition={{ duration: 0.25 }} />
              </div>
              <Link href={`/orders/${open.id}`} className="font-mono text-sm text-copper">OPEN THE MATCH →</Link>
            </>
          )}
          <a href={links.reactscanAddr(addr.reactive)} target="_blank" rel="noreferrer" className="mt-auto text-sm text-mute hover:text-cream">
            Referee on Reactive Lasna ↗
          </a>
        </section>
      </div>
    </div>
  );
}

export default function Arena() {
  const [mode, setMode] = useState<"replay" | "live">("replay");
  return (
    <main className="mx-auto flex max-w-[1280px] flex-col gap-8 px-5 pb-16 pt-12 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-2.5">
          <div className="kicker">The Arena</div>
          <h1 className="h-display text-[clamp(44px,5vw,68px)] leading-none">Throw a punch.</h1>
        </div>
        <div className="flex gap-2 rounded-full border border-line bg-panel p-1.5">
          {(["replay", "live"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`rounded-full px-5 py-3 font-semibold transition-colors ${mode === m ? "bg-copper text-ink" : "text-dust"}`}>
              {m === "replay" ? "Replay" : "Live on testnet"}
            </button>
          ))}
        </div>
      </div>
      {mode === "replay" ? <Replay /> : <Live />}
    </main>
  );
}
