# Pinfall architecture

## The idea in one line

A stop-loss with a **time condition**: sell only if price stays past the line for N seconds. Enforcing that on-chain needs a clock, so the clock and the watcher live on Reactive Network (Omni), and the money and the final checks live on Unichain.

Live addresses for every component: [deployments.md](deployments.md).

## Components

```mermaid
flowchart LR
  subgraph U["Unichain Sepolia · 1301"]
    You((You)) -->|placeStop / cancelStop| Book[PinfallBook]
    Faucet[PinfallFaucet] -->|mint| Tokens[(mWETH · mUSDC)]
    Ring[Ringmaster] -->|drop / bounce / reset| Pool[Uniswap v4 pool<br/>PoolManager]
    Book -->|swap, floor = price limit| Pool
    Proxy[Reactive callback proxy] -->|arm / disarm / fire| Book
  end
  subgraph R["Reactive Lasna · Omni · 5318007"]
    Cron[[Cron1 · every block ~1s]] --> Ref[PinfallReactive]
    Ref -->|requestCallbackV_1_0| Sys[(SYSTEM 0x8888…)]
  end
  Pool -. Swap events .-> Ref
  Book -. StopPlaced / Armed / KickedOut / Pinned / Floored / Cancelled .-> Ref
  Sys -. callback tx .-> Proxy
```

### PinfallBook (Unichain Sepolia)
- **Holds stops**: `{owner, zeroForOne, amountIn, triggerTick, holdSecs, floorSqrtPriceX96, armedAt, status}`.
- **The line is a tick.** Selling token0 triggers at `tick <= line`, selling token1 at `tick >= line`. The app converts "USD per mWETH" to ticks for either token order.
- **Callbacks** `arm`, `disarm`, `fire` take `address sender` first. Reactive's proxy overwrites it with the requesting reactive contract's address. The book requires `msg.sender == callbackProxy` (`AbstractPayer.onlyServiceProvider`) **and** `sender == reactive`.
- **`fire` decides for itself.** It re-reads `slot0`. If price is no longer past the line it emits `KickedOut`. If `block.timestamp < armedAt + holdSecs` it returns (the reactive side retries). Otherwise it swaps exact-in through `PoolManager.unlock` with `sqrtPriceLimitX96 = floor`, refunds anything unsold, and emits `Pinned`. If price is already past the floor it returns the tokens and emits `Floored`.
- **Pays for callbacks** in Unichain ETH (`pay()` from the proxy, or `coverDebt()`).

### PinfallReactive (Reactive Lasna, Omni)
Built on `reactive-lib-omni` (`AbstractReactive`, `SYSTEM = 0x8888…`).
- **Subscriptions (constructor):**
  - `PoolManager.Swap` on chain 1301, filtered by `topic1 = poolId`
  - the book's six lifecycle events
  - `Cron1` from `0x…fffFfF` on Reactive itself
- **State:** last seen tick, open stops (max 64), per-stop `{armed, armedAtTick, lastAction, lastSentTick}`, `cronCount`.
- **The referee** (`_evaluate`):
  - not armed + past the line → `arm`
  - armed + back over the line → `disarm`
  - armed + past the line + `cronCount − armedAtTick ≥ holdSecs` (on a cron tick) → `fire`
  - Unanswered requests are re-sent (arm/disarm after ~5 ticks, fire every ~2 ticks until it lands).
- `StopPlaced` carries the live tick, so a stop placed when price is already past the line arms immediately, without waiting for a swap.
- Pays for its own reactive transactions in lREACT. `pauseCron()` / `resumeCron()` save funds between demos.

### Ringmaster (Unichain Sepolia, testnet only)
Moves the demo pool to a target price with a price-limited swap: `drop(bps)` pushes mWETH down, `bounce()` returns to the price before the last drop, `reset()` returns to the $3,000 home price. It mints its own mock tokens.

## Timing

```
t=0.0  Unichain: crash tx mined (Swap event)
t≈1–2  Reactive: Swap delivered → arm requested
t≈2–3  Unichain: arm() callback → armedAt = block.timestamp
t≈3+N  Reactive: cron ticks reach the count → fire requested (retries every ~2s if early)
t≈4+N  Unichain: fire() → checks again → swap → Pinned
```
The count is enforced on **Unichain's clock** (`block.timestamp`). Reactive's cron only decides when to ask.

## Trust and failure modes

| If… | Then… |
|---|---|
| Someone calls the book directly | Reverts: not the callback proxy |
| Another reactive contract calls through the proxy | Reverts: `UnknownSender` |
| Reactive fires early | No-op. The book checks `armedAt + holdSecs` |
| Reactive misses a bounce | `fire` re-checks the price. If price is back over the line: `KickedOut`, no sale |
| Price gaps past the floor | Swap stops at the floor (partial fill + refund), or tokens are returned (`Floored`) |
| Reactive stalls or runs out of lREACT | Stops wait. Users can cancel any time |

## Tests
`contracts/test/Pinfall.t.sol` deploys Uniswap's real `PoolManager`, a full-range pool and every Pinfall contract. It installs a mock Reactive system contract at `0x8888…`, feeds `react()` the actual recorded logs, relays callback requests as the proxy (injecting the sender), and advances a cron clock with `vm.warp`.
