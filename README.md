<p align="center">
  <img src="docs/brand/logo-wordmark.png" alt="Pinfall" width="560">
</p>

<h3 align="center">A stop-loss that sells only when the drop holds.</h3>
<p align="center">Wicks don't count. One. Two. Three.</p>

<p align="center">
  <b><a href="https://pinfall-omega.vercel.app">Live app</a></b> ·
  <b><a href="https://youtu.be/deUYYEH7qOk">Demo video</a></b> ·
  <b><a href="docs/pitch-deck.pptx">Pitch deck</a></b> ·
  <b><a href="docs/architecture.md">Architecture</a></b> ·
  <b><a href="docs/demo-script.md">Demo script</a></b>
</p>

| | |
|---|---|
| **Live app** | https://pinfall-omega.vercel.app |
| **Demo video (YouTube)** | https://youtu.be/deUYYEH7qOk |
| **Pitch deck** | [docs/pitch-deck.pptx](docs/pitch-deck.pptx) |
| **Networks** | Unichain Sepolia (1301) · Reactive Lasna / Omni (5318007) |
| **Built for** | Reactive Omni Buildathon · track *Every Second Counts* |

![Pinfall](docs/thumbnail.png)

---

## Deployed contracts

<!-- CONTRACTS:START -->
| Contract | Chain | Address | What it does |
|---|---|---|---|
| PinfallBook | Unichain Sepolia | [`0xE2953D68557012Ac9bEa6af41A1815C7f58B07B3`](https://sepolia.uniscan.xyz/address/0xE2953D68557012Ac9bEa6af41A1815C7f58B07B3) | Holds stops, arms / disarms, sells after the count |
| PinfallReactive | Reactive Lasna | [`0xbA7C987537E1F7872bc4E7f856921CFe10389c20`](https://lasna.reactscan.net/address/0xbA7C987537E1F7872bc4E7f856921CFe10389c20) | Watches the pool, counts on cron, calls the book |
| Ringmaster | Unichain Sepolia | [`0xDFf679861e79aA25ed808e9d1855C8e3c2F74490`](https://sepolia.uniscan.xyz/address/0xDFf679861e79aA25ed808e9d1855C8e3c2F74490) | Arena: makes wicks and crashes on the demo pool |
| PinfallFaucet | Unichain Sepolia | [`0x18f84614c4D65b98003284acFFdadFD0D890E7c8`](https://sepolia.uniscan.xyz/address/0x18f84614c4D65b98003284acFFdadFD0D890E7c8) | Free mWETH + mUSDC, once an hour |
| mWETH | Unichain Sepolia | [`0x1419983438564d4f7c713c752BC1772C5a7cE8de`](https://sepolia.uniscan.xyz/address/0x1419983438564d4f7c713c752BC1772C5a7cE8de) | Test token |
| mUSDC | Unichain Sepolia | [`0x00bA15D8b9C2F1F80f683d420998768d916F1da1`](https://sepolia.uniscan.xyz/address/0x00bA15D8b9C2F1F80f683d420998768d916F1da1) | Test token |
| PoolManager (Uniswap v4) | Unichain Sepolia | [`0x00B036B58a818B1BC34d502D3fE730Db729e62AC`](https://sepolia.uniscan.xyz/address/0x00B036B58a818B1BC34d502D3fE730Db729e62AC) | Official v4 singleton |
| Pool ID | Unichain Sepolia | `0x315fd2ba9dce0ee57640b1d4cf70ed303ce3688d66913f4d9027f15ed78d4df3` | mWETH / mUSDC · 0.30% · tick spacing 60 |
<!-- CONTRACTS:END -->

> This table fills itself in: `make deploy` runs `scripts/sync-deployments.mjs`, which writes the addresses here and into the app.
>
> Full record (deploy transactions, pool settings, funding and cron notes): **[docs/deployments.md](docs/deployments.md)**.

### Proof of the full loop

Stop #1, run by `node scripts/smoke.mjs` on 2026-12-05: sell 1 mWETH if it stays under $2,910 for 3s, floor $2,400. The pool crashed 8% to $2,760, the stop armed 2 blocks later and sold 5 blocks after that.

| Step | Chain | Transaction |
|---|---|---|
| Stop placed (`StopPlaced`) | Unichain Sepolia | [`0xebc54485…e602`](https://sepolia.uniscan.xyz/tx/0xebc5448530ffd6eb8ca2fe42244a0c6bcee3ab43df31f784463ae438a68ee602) |
| Pool crashed 8% (`Ringmaster.drop`) | Unichain Sepolia | [`0xd7b98c57…ef04`](https://sepolia.uniscan.xyz/tx/0xd7b98c57a9b72a276ff5ad45f350bc4c4ad8da731dd6e0118ff4779d2484ef04) |
| Reactive saw the Swap and requested `arm` | Reactive Lasna | [`0x739c6bed…aa13`](https://lasna.reactscan.net/tx/0x739c6bed65e0a982af2335a83e946e30b76e1c7900f00b7e3590b945a10eaa13) |
| Count starts (`Armed`, via callback proxy) | Unichain Sepolia | [`0xa678d7ba…25f8`](https://sepolia.uniscan.xyz/tx/0xa678d7ba53cd3fc04bda69ddf4d7b9e3125f39fe820a91d359b5a15d8d1825f8) |
| Cron reached the count, Reactive requested `fire` | Reactive Lasna | [`0xe515e116…3bb2`](https://lasna.reactscan.net/tx/0xe515e11658c2bcd3423a146916c228c48d5f585be01998ddb80e5bef973a3bb2) |
| Count done, sold (`Pinned`, via callback proxy) | Unichain Sepolia | [`0x3db0fe8d…9833`](https://sepolia.uniscan.xyz/tx/0x3db0fe8d69d975ad71188747bd1393e97956b4e00695de2fff37dd90d04d9833) |
| A wick, kicked out (`KickedOut`, callback) | Unichain Sepolia | _record from the Arena's "Throw a wick"_ |

---

## The problem

Every on-chain stop-loss fires the moment price **touches** your line: Uniswap stop hooks, keeper bots, even Reactive's own stop-order demo. Markets wick. Price stabs through a level for a second and comes right back. A touch stop sells you at the bottom, and you watch the recovery from the sidelines. On-chain it's worse: one block of flash-loan-sized trading can fake a dip and trip every stop on a pool.

Exchanges solved this years ago with confirmation ("close below for X"). On-chain nobody has, for a simple reason: **a hook can't tell time.** It only runs when someone trades.

## The fix

Pinfall adds one rule: **a sale needs a full count.**

1. **Draw your line**: the price you won't hold below.
2. **Pick the count**: 3, 5 or 10 seconds below it.
3. **Drop holds, you're out.** Bounce back first? Kick-out. You stay in.

You also set a **floor**, a hard price limit the sale can never cross.

It's named after wrestling: a pin only counts if it's held for three. A wick is a kick-out. A real crash is the three-count.

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant U as You
    participant B as PinfallBook (Unichain)
    participant P as Uniswap v4 pool (Unichain)
    participant R as PinfallReactive (Reactive Omni)
    participant C as Cron (every Reactive block, ~1s)

    U->>B: placeStop(line, count, floor) · tokens in
    B-->>R: StopPlaced (with the live tick)
    P-->>R: Swap event · price crosses the line
    R->>B: callback arm(id)
    B->>B: re-checks the pool, records armedAt = block.timestamp
    alt price bounces back
        P-->>R: Swap event · back over the line
        R->>B: callback disarm(id) → KickedOut, still in
    else price stays down
        C-->>R: tick, tick, tick
        R->>B: callback fire(id)
        B->>B: still past the line? held ≥ count? then swap with floor as limit
        B-->>U: mUSDC out (+ refund of anything unsold)
    end
```

| Piece | Chain | Job |
|---|---|---|
| `PinfallBook` | Unichain Sepolia | Holds stops. `arm` / `disarm` / `fire` are callback-only. Re-checks everything against the live pool and `block.timestamp`, then swaps through Uniswap v4 with the floor as `sqrtPriceLimitX96`. |
| `PinfallReactive` | Reactive Lasna (Omni) | Subscribes to the pool's `Swap` events (filtered by pool id), the book's lifecycle events and `Cron1`. Tracks the tick, decides when to arm, disarm or fire, and requests callbacks with `SYSTEM.requestCallbackV_1_0`. |
| `Ringmaster` | Unichain Sepolia | Arena helper: `drop(bps)`, `bounce()`, `reset()` move the demo pool so anyone can make a wick or a crash. |
| `PinfallFaucet` | Unichain Sepolia | 5 mWETH + 15,000 mUSDC per hour per wallet. |

More detail: [docs/architecture.md](docs/architecture.md).

### Why it needs Reactive Omni

* **A clock.** Reactive's `Cron1` fires every block. That's the only way "held for 3 seconds" can be enforced without a bot.
* **Seconds that mean seconds.** On the old ~7s blocks a 3-block count was ~21s, too slow to protect anyone. Omni's ~1s blocks make a 3-second count real.
* **Cross-chain eyes.** The referee lives on Reactive and watches Unichain directly. No oracle and no keeper.

### Safety model: the referee can't cheat

* Callbacks are accepted only from Reactive's **callback proxy** on Unichain **and** only when the injected sender is **our** reactive contract (`UnknownSender` otherwise).
* The book **never trusts the request**: `fire` re-reads the pool (`StateLibrary.getSlot0`) and checks `block.timestamp ≥ armedAt + count`. If price is back over the line, it disarms instead.
* The **floor is a hard limit** on the swap. If price is already past the floor, the tokens go back to you (`Floored`).
* Users can **cancel any time** and get tokens back.
* Worst case if Reactive misbehaves: it can delay or skip, but it can't sell you early or below your floor.

---

## Try it (testnet)

1. **Faucet**: get Unichain Sepolia ETH ([Alchemy](https://www.alchemy.com/faucets/unichain-sepolia)), then claim mWETH + mUSDC in the app.
2. **New stop**: sell 1 mWETH, line 3% under, count 3s, floor 20% under.
3. **Arena → Live on testnet**: *Throw a wick* (the stop arms, gets kicked out, you stay in), then *Real crash* (1, 2, 3, sold). Every step links to Uniscan.

The Arena also has an offline **Replay** that runs without a wallet.

---

## Run it locally

Needs: Foundry, Node 20+, git.

```bash
git clone --recursive https://github.com/Akanimoh12/pinfall && cd pinfall
make install          # submodules + web deps
make test             # 10 end-to-end tests (real v4 PoolManager, simulated Reactive relay)
make web              # http://localhost:3000
```

## Deploy (about 5 minutes)

```bash
cp .env.example .env  # add PRIVATE_KEY (testnet-only wallet)
make deploy           # Unichain → Lasna → wire → sync addresses into app + README
make verify           # Sourcify, both chains
node scripts/smoke.mjs  # live loop on testnet: claim → stop → crash → count → sold → reset
make status           # funding, debts, tick, cron count
```

Funding the deployer needs:

| What | Where | How much | Get it |
|---|---|---|---|
| ETH | Unichain Sepolia | ~0.1 | [Alchemy faucet](https://www.alchemy.com/faucets/unichain-sepolia) |
| lREACT | Reactive Lasna | ~3 | Send Sepolia ETH to `0x9b9BB25f1A81078C544C829c5EB7822d747Cf434` (Ethereum Sepolia) or Base Sepolia ETH to `0x2afaFD298b23b62760711756088F75B7409f5967`. 1 ETH = 100 lREACT |

Host the app: import `frontend/` into Vercel (framework: Next.js). No env vars required. Optional: `NEXT_PUBLIC_UNICHAIN_RPC`, `NEXT_PUBLIC_GITHUB_URL`, `NEXT_PUBLIC_VIDEO_URL`.

---

## Repo map

```
contracts/
  src/PinfallBook.sol        stops, callbacks, v4 swap with floor
  src/PinfallReactive.sol    the referee on Reactive Omni
  src/Ringmaster.sol         Arena price mover (testnet only)
  src/PinfallFaucet.sol      test tokens
  src/base/V4Swapper.sol     exact-in v4 swap helper
  test/Pinfall.t.sol         end-to-end: wick, hold, floor, auth, faucet
  script/                    DeployUnichain → DeployReactive → Wire
frontend/                    Next.js 15 · wagmi · viem · Framer Motion · Tailwind
scripts/                     sync-deployments · verify · status · smoke · export-abis
docs/                        pitch deck · demo script · architecture · thumbnail · brand
```

## Tests

```
[PASS] test_WickDoesNotCount()
[PASS] test_DropThatHoldsSells()
[PASS] test_AlreadyBelowWhenPlacedArmsRightAway()
[PASS] test_FloorIsNeverBroken()
[PASS] test_CancelReturnsTokens()
[PASS] test_OnlyTheProxyAndOurReactiveCanCall()
[PASS] test_FireTooEarlyDoesNothing()
[PASS] test_ResetGoesHome()
[PASS] test_FaucetCooldown()
[PASS] test_RejectsBadStops()
```

The tests deploy Uniswap's real `PoolManager`, feed the reactive contract the real logs the pool and book emit, relay its callback requests the way Reactive's callback proxy does (injecting the sender address), and tick a cron clock while warping time.

## Honest limits

* **Not faster than MEV.** Reactive acts after events are confirmed. Pinfall protects you from wicks and fake dips. It doesn't race searchers inside a block.
* **Liveness depends on Reactive.** If Reactive stalls, stops wait. They never sell early or below the floor.
* **Testnet scope.** One demo pool (mWETH/mUSDC, 0.30%), 18-decimal mock tokens, up to 64 watched stops, and Cron1 runs continuously (`pauseCron()` saves lREACT).

## Roadmap

Trailing pins · take-profit with a count · any v4 pool · per-user reactive contracts · Unichain mainnet.

## License

MIT
