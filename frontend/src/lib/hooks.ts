"use client";

import { useState } from "react";
import { useAccount, useReadContract, useReadContracts, useWriteContract, usePublicClient } from "wagmi";
import type { Abi, Address } from "viem";
import { addr, chain, deployed } from "@/config";
import { bookAbi, tokenAbi } from "@/abi";
import { sqrtX96ToUsd } from "./price";

/** Live pool price (USD per mWETH), refreshed every second. */
export function usePoolPrice() {
  const q = useReadContracts({
    contracts: [
      { address: addr.book, abi: bookAbi, functionName: "currentSqrtPriceX96", chainId: chain.id },
      { address: addr.book, abi: bookAbi, functionName: "currentTick", chainId: chain.id },
    ],
    query: { enabled: deployed, refetchInterval: 1000 },
  });
  const sqrt = q.data?.[0]?.result as bigint | undefined;
  const tick = q.data?.[1]?.result as number | undefined;
  return { usd: sqrt ? sqrtX96ToUsd(sqrt) : undefined, tick, sqrt, refetch: q.refetch };
}

export function useBalances() {
  const { address } = useAccount();
  const q = useReadContracts({
    contracts: [
      { address: addr.weth, abi: tokenAbi, functionName: "balanceOf", args: [address as Address], chainId: chain.id },
      { address: addr.usdc, abi: tokenAbi, functionName: "balanceOf", args: [address as Address], chainId: chain.id },
    ],
    query: { enabled: deployed && !!address, refetchInterval: 4000 },
  });
  return {
    weth: q.data?.[0]?.result as bigint | undefined,
    usdc: q.data?.[1]?.result as bigint | undefined,
    refetch: q.refetch,
  };
}

export function useAllowance(token: Address, spender: Address) {
  const { address } = useAccount();
  return useReadContract({
    address: token,
    abi: tokenAbi,
    functionName: "allowance",
    args: [address as Address, spender],
    chainId: chain.id,
    query: { enabled: deployed && !!address },
  });
}

/** Send a transaction and wait for it, with a human status line. */
export function useTx() {
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient({ chainId: chain.id });
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [hash, setHash] = useState<`0x${string}` | undefined>();

  async function send(args: { address: Address; abi: Abi; functionName: string; args?: readonly unknown[]; label: string }) {
    setBusy(true);
    setStatus(`${args.label}: confirm in your wallet…`);
    try {
      const h = await writeContractAsync({
        address: args.address,
        abi: args.abi,
        functionName: args.functionName,
        args: args.args,
        chainId: chain.id,
      } as never);
      setHash(h);
      setStatus(`${args.label}: on its way…`);
      const receipt = await client!.waitForTransactionReceipt({ hash: h });
      setStatus(receipt.status === "success" ? `${args.label}: done.` : `${args.label}: failed.`);
      return receipt;
    } catch (e) {
      const msg = (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
      setStatus(`${args.label}: ${msg}`);
      throw e;
    } finally {
      setBusy(false);
    }
  }
  return { send, status, busy, hash, setStatus };
}
