"use client";

import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { chain } from "@/config";
import { short } from "@/lib/price";
import { useEffect, useState } from "react";

export function ConnectButton() {
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return <span className="btn-ghost px-4 py-2.5 text-sm">Connect</span>;

  if (!isConnected) {
    return (
      <button
        className="btn-ghost px-4 py-2.5 text-sm"
        disabled={isPending}
        onClick={() => connectors[0] && connect({ connector: connectors[0] })}
      >
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }
  if (chainId !== chain.id) {
    return (
      <button className="btn-copper px-4 py-2.5 text-sm" onClick={() => switchChain({ chainId: chain.id })}>
        Switch to {chain.name}
      </button>
    );
  }
  return (
    <button
      className="rounded-full border border-edge bg-panel2 px-4 py-2.5 font-mono text-[13px]"
      onClick={() => disconnect()}
      title="Disconnect"
    >
      {short(address)}
    </button>
  );
}
