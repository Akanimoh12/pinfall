# Pinfall deployments

Live on **Unichain Sepolia** (chain 1301) and **Reactive Lasna** (chain 5318007, Reactive Omni). Deployed on 2026-12-05.

The machine-readable copies are [`contracts/deployments/unichain-sepolia.json`](../contracts/deployments/unichain-sepolia.json), [`contracts/deployments/lasna.json`](../contracts/deployments/lasna.json) and the app's [`frontend/src/config/deployments.json`](../frontend/src/config/deployments.json). They are written by `make deploy` / `make sync`.

## Contracts

| Contract | Chain | Address | Role |
|---|---|---|---|
| **PinfallBook** | Unichain Sepolia | [`0xE2953D68557012Ac9bEa6af41A1815C7f58B07B3`](https://sepolia.uniscan.xyz/address/0xE2953D68557012Ac9bEa6af41A1815C7f58B07B3) | Holds stops. Accepts `arm` / `disarm` / `fire` only from the callback proxy on behalf of PinfallReactive. Sells through the v4 pool with the floor as the price limit. |
| **PinfallReactive** | Reactive Lasna | [`0xbA7C987537E1F7872bc4E7f856921CFe10389c20`](https://lasna.reactscan.net/address/0xbA7C987537E1F7872bc4E7f856921CFe10389c20) | The referee. Watches the pool and the book, counts on Cron1, requests callbacks. |
| **Ringmaster** | Unichain Sepolia | [`0xDFf679861e79aA25ed808e9d1855C8e3c2F74490`](https://sepolia.uniscan.xyz/address/0xDFf679861e79aA25ed808e9d1855C8e3c2F74490) | Arena helper: `drop(bps)`, `bounce()`, `reset()` on the demo pool. |
| **PinfallFaucet** | Unichain Sepolia | [`0x18f84614c4D65b98003284acFFdadFD0D890E7c8`](https://sepolia.uniscan.xyz/address/0x18f84614c4D65b98003284acFFdadFD0D890E7c8) | 5 mWETH + 15,000 mUSDC per wallet per hour. |
| **mWETH** | Unichain Sepolia | [`0x1419983438564d4f7c713c752BC1772C5a7cE8de`](https://sepolia.uniscan.xyz/address/0x1419983438564d4f7c713c752BC1772C5a7cE8de) | Test token, 18 decimals. Pool currency1. |
| **mUSDC** | Unichain Sepolia | [`0x00bA15D8b9C2F1F80f683d420998768d916F1da1`](https://sepolia.uniscan.xyz/address/0x00bA15D8b9C2F1F80f683d420998768d916F1da1) | Test token, 18 decimals. Pool currency0. |
| Liquidity router (v4 test router) | Unichain Sepolia | [`0x2Ec611D511C2A6AB5cB35E7476D45f736470deC4`](https://sepolia.uniscan.xyz/address/0x2Ec611D511C2A6AB5cB35E7476D45f736470deC4) | Used once at deploy to add full-range liquidity. |

### External contracts used

| Contract | Chain | Address |
|---|---|---|
| Uniswap v4 PoolManager | Unichain Sepolia | [`0x00B036B58a818B1BC34d502D3fE730Db729e62AC`](https://sepolia.uniscan.xyz/address/0x00B036B58a818B1BC34d502D3fE730Db729e62AC) |
| Reactive callback proxy | Unichain Sepolia | [`0x775c9B990ADe401060B78D0e98684eEf8d2466C1`](https://sepolia.uniscan.xyz/address/0x775c9B990ADe401060B78D0e98684eEf8d2466C1) |
| Reactive system contract | Reactive Lasna | `0x8888888888888888888888888888888888888888` |
| Cron source | Reactive Lasna | `0x0000000000000000000000000000000000fffFfF` (topic Cron1) |

## Demo pool

| Field | Value |
|---|---|
| Pool ID | `0x315fd2ba9dce0ee57640b1d4cf70ed303ce3688d66913f4d9027f15ed78d4df3` |
| Pair | mUSDC (currency0) / mWETH (currency1), so `wethIsToken0 = false` |
| Fee · tick spacing · hooks | 0.30% (3000) · 60 · none |
| Home price | $3,000 per mWETH (`sqrtPriceX96 = 1446501726624926496477173928`, tick ≈ −80068) |
| Liquidity | 5,000e18, full range (ticks −887220 … 887220) |
| Deploy block | 69645603 |

Because mWETH is currency1, selling mWETH is `zeroForOne = false` and a stop's line triggers at `tick >= line`. The app and `smoke.mjs` handle both orders.

## Deploy transactions

### Unichain Sepolia

| Step | Transaction |
|---|---|
| mWETH created | [`0x2ac8da4f…3b0b`](https://sepolia.uniscan.xyz/tx/0x2ac8da4fe7a3f423c759e869745fa62c134a27fe5c8d4c75b5fe5fbf949e3b0b) |
| mUSDC created | [`0xe0339b7f…055e`](https://sepolia.uniscan.xyz/tx/0xe0339b7fe0e82d1459cf6328a35ecf19ca13649438926a77e996c48c2646055e) |
| Pool initialized at $3,000 | [`0x451663ca…2f11`](https://sepolia.uniscan.xyz/tx/0x451663cab38d515674abf99307d93f774fef11b6672f0cd99c6912188d182f11) |
| Full-range liquidity added | [`0x9f62fda3…3434`](https://sepolia.uniscan.xyz/tx/0x9f62fda3e78a87beae28ddca6a00f91016777b1e84d142775cabf96786483434) |
| PinfallFaucet created | [`0x14cbac1e…8831`](https://sepolia.uniscan.xyz/tx/0x14cbac1e60e76b3806fa4ea970253a3aa5a3ddcae32123805185a7d133f78831) |
| Ringmaster created | [`0xfee53381…c896`](https://sepolia.uniscan.xyz/tx/0xfee53381545906b2f037f246d745411ea0e03f75871442d2ab8ecc903bcac896) |
| PinfallBook created (funded 0.02 ETH) | [`0x763ebe2f…6789`](https://sepolia.uniscan.xyz/tx/0x763ebe2f3a0256ce4a300a0f97e71dfb63803aac6f6228b10104943045796789) |
| Book wired to PinfallReactive (`setReactive`) | [`0x0379122a…840f`](https://sepolia.uniscan.xyz/tx/0x0379122a579b24e10534fff1f5d5017506a71693dbd6fb43b38dfe2ffedb840f) |

The full list, including mints and minter grants, is in `contracts/broadcast/DeployUnichain.s.sol/1301/run-latest.json`.

### Reactive Lasna

| Step | Transaction |
|---|---|
| PinfallReactive created (funded 1 lREACT, 8 subscriptions) | [`0xe3cdab38…04f9`](https://lasna.reactscan.net/tx/0xe3cdab389512142ff5e07d92571fd55f1afe55b9e6e8c6ca5297fa317ea504f9) |
| Cron paused to save lREACT (`pauseCron`) | [`0x5e725b62…bb2f`](https://lasna.reactscan.net/tx/0x5e725b625266103e1d68af7f2348f7ba3a6b3de3546a804df4ded7f0caa0bb2f) |

## Operating notes

* **Cron cost.** With Cron1 subscribed, the reactive contract pays for one reactive transaction per Lasna block: about 0.012 lREACT per tick, roughly 43 lREACT per hour. Keep the cron **paused** between demos and resume it just before one:
  ```bash
  cast send 0xbA7C987537E1F7872bc4E7f856921CFe10389c20 "resumeCron()" --rpc-url $REACTIVE_RPC --private-key $PRIVATE_KEY
  cast send 0xbA7C987537E1F7872bc4E7f856921CFe10389c20 "pauseCron()"  --rpc-url $REACTIVE_RPC --private-key $PRIVATE_KEY
  ```
  While the cron is paused, stops still arm and kick out on Swap events, but they cannot reach the count and sell.
* **Top-ups.** Reactive: send lREACT to the reactive contract, then call `coverDebt()`. Book: send Unichain Sepolia ETH to the book, then call `coverDebt()`. `make status` shows both balances and debts.
* **Reset the demo price** with the Arena's *Reset price* button or `cast send 0xDFf679861e79aA25ed808e9d1855C8e3c2F74490 "reset()"`.
