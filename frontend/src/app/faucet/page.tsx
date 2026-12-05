"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useAccount, useReadContract, useWalletClient } from "wagmi";
import type { Address } from "viem";
import { addr, chain, deployed, links } from "@/config";
import { faucetAbi } from "@/abi";
import { useBalances, useTx } from "@/lib/hooks";
import { fmtToken } from "@/lib/price";

export default function Faucet() {
  const { address, isConnected } = useAccount();
  const { data: wallet } = useWalletClient();
  const { weth, usdc, refetch } = useBalances();
  const tx = useTx();
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const next = useReadContract({
    address: addr.faucet, abi: faucetAbi, functionName: "nextClaimAt", args: [address as Address], chainId: chain.id,
    query: { enabled: deployed && !!address },
  });
  const nextAt = Number((next.data as bigint | undefined) ?? 0n);
  const wait = Math.max(0, nextAt - now);
  const mm = String(Math.floor(wait / 60)).padStart(2, "0");
  const ss = String(wait % 60).padStart(2, "0");

  async function claim() {
    await tx.send({ address: addr.faucet, abi: faucetAbi, functionName: "claim", label: "Claim" });
    next.refetch();
    refetch();
  }
  async function watch(token: Address, symbol: string) {
    await wallet?.watchAsset({ type: "ERC20", options: { address: token, symbol, decimals: 18 } });
  }

  return (
    <main className="mx-auto flex max-w-[1280px] flex-col gap-8 px-5 pb-16 pt-12 md:px-8">
      <div className="flex flex-col gap-2.5">
        <div className="kicker">Testnet · Unichain Sepolia</div>
        <h1 className="h-display text-[clamp(48px,6vw,84px)]">Grab your gloves.</h1>
        <p className="text-[19px] text-sand">Free test tokens. Real chain. No real money.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="card flex flex-col gap-4 p-7">
          <div className="font-display text-[64px] leading-[0.8] text-rope">1</div>
          <h2 className="text-2xl font-bold">Get gas</h2>
          <p className="text-dust">A little Unichain Sepolia ETH pays for clicks.</p>
          <div className="mt-auto flex flex-col gap-2.5">
            <a href={links.ethFaucet} target="_blank" rel="noreferrer" className="btn-ghost px-5 py-3.5">Alchemy faucet ↗</a>
            <a href={links.ethFaucetAlt} target="_blank" rel="noreferrer" className="btn-ghost px-5 py-3.5">Chainlink faucet ↗</a>
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="flex flex-col gap-4 rounded-3xl border-[1.5px] border-copper bg-panel p-7">
          <div className="font-display text-[64px] leading-[0.8] text-copper">2</div>
          <h2 className="text-2xl font-bold">Claim tokens</h2>
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between rounded-2xl bg-panel2 px-4 py-3.5"><b>mWETH</b><span className="font-mono font-bold">+5.00</span></div>
            <div className="flex justify-between rounded-2xl bg-panel2 px-4 py-3.5"><b>mUSDC</b><span className="font-mono font-bold">+15,000.00</span></div>
          </div>
          {wait > 0 ? (
            <div className="rounded-full bg-panel2 py-4 text-center font-mono font-bold text-copper">CLAIMED · NEXT IN {mm}:{ss}</div>
          ) : (
            <button disabled={!isConnected || !deployed || tx.busy} onClick={() => claim().catch(() => {})} className="btn-copper py-4 text-[17px]">
              {isConnected ? (tx.busy ? "Claiming…" : "Claim both") : "Connect wallet first"}
            </button>
          )}
          <p className="text-center text-sm text-mute">{tx.status || "Once an hour per wallet."}</p>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }} className="card flex flex-col gap-4 p-7">
          <div className="font-display text-[64px] leading-[0.8] text-rope">3</div>
          <h2 className="text-2xl font-bold">Step in</h2>
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between"><span className="text-dust">Your mWETH</span><span className="font-mono font-bold">{fmtToken(weth)}</span></div>
            <div className="flex justify-between"><span className="text-dust">Your mUSDC</span><span className="font-mono font-bold">{fmtToken(usdc)}</span></div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button disabled={!wallet || !deployed} onClick={() => watch(addr.weth, "mWETH").catch(() => {})} className="btn-ghost flex-1 px-4 py-3 text-sm">Add mWETH</button>
            <button disabled={!wallet || !deployed} onClick={() => watch(addr.usdc, "mUSDC").catch(() => {})} className="btn-ghost flex-1 px-4 py-3 text-sm">Add mUSDC</button>
          </div>
          <Link href="/new" className="btn-cream mt-auto py-3.5">Set your first stop</Link>
        </motion.section>
      </div>
    </main>
  );
}
