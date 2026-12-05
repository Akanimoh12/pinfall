import { http, createConfig, injected } from "wagmi";
import { foundry, unichainSepolia } from "viem/chains";
import { defineChain, type Address, type Chain, type Hex } from "viem";
import raw from "./deployments.json";

/** Local Anvil (31337) for development, Unichain Sepolia (1301) otherwise. Follows deployments.json. */
export const isLocal = raw.unichain.chainId === foundry.id;
export const chain: Chain = isLocal ? foundry : unichainSepolia;

export const lasna = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "Lasna REACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: ["https://lasna-rpc.rnk.dev/"] } },
  blockExplorers: { default: { name: "Reactscan", url: "https://lasna.reactscan.net" } },
  testnet: true,
});

export const rpcUrl = isLocal
  ? process.env.NEXT_PUBLIC_LOCAL_RPC || "http://127.0.0.1:8545"
  : process.env.NEXT_PUBLIC_UNICHAIN_RPC || "https://sepolia.unichain.org";

export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [chain.id]: http(rpcUrl) },
  ssr: true,
});

export const deployed = raw.deployed;
export const addr = {
  book: raw.unichain.book as Address,
  faucet: raw.unichain.faucet as Address,
  ringmaster: raw.unichain.ringmaster as Address,
  weth: raw.unichain.mWETH as Address,
  usdc: raw.unichain.mUSDC as Address,
  poolManager: raw.unichain.poolManager as Address,
  reactive: raw.lasna.reactive as Address,
};
export const pool = {
  id: raw.unichain.poolId as Hex,
  wethIsToken0: raw.unichain.wethIsToken0,
  deployBlock: BigInt(raw.unichain.deployBlock),
};

export const links = {
  uniscanTx: (h: string) => `https://sepolia.uniscan.xyz/tx/${h}`,
  uniscanAddr: (a: string) => `https://sepolia.uniscan.xyz/address/${a}`,
  reactscanAddr: (a: string) => `https://lasna.reactscan.net/address/${a}`,
  ethFaucet: "https://www.alchemy.com/faucets/unichain-sepolia",
  ethFaucetAlt: "https://faucets.chain.link/unichain-testnet",
  github: process.env.NEXT_PUBLIC_GITHUB_URL || "https://github.com/",
  video: process.env.NEXT_PUBLIC_VIDEO_URL || "",
};
