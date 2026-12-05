# Buildathon submission checklist

Reactive Omni Buildathon · track **Every Second Counts** (Unichain Sepolia).

| Need | Where | Done |
|---|---|---|
| Public, open-source repo | GitHub (MIT) | ☐ |
| Deployed contract addresses | README → Deployed contracts (auto-filled by `make deploy`) | ☐ |
| Tx hashes showing the full loop (origin event → callback) | README → Proof of the full loop (from `node scripts/smoke.mjs`) | ☐ |
| Demo video under 3 minutes | YouTube, script in `docs/demo-script.md` | ☐ |
| Live app | Vercel, root `frontend/` | ☐ |
| Pitch deck | `docs/pitch-deck.pptx` (fill the three links on the "Try it live" slide) | ☐ |
| Thumbnail | `docs/thumbnail.png` (1280×720) | ☐ |

## How Pinfall maps to the judging

- **Execution:** live contracts on Unichain Sepolia + Reactive Lasna. The smoke test and the Arena produce the full loop on demand (Swap event → reactive tx → `arm` callback → cron → `fire` callback → `Pinned`).
- **Integration:** the reactive contract does the core job: it is the watcher and the clock. Without it, a time-confirmed stop needs a bot.
- **Usefulness:** stop hunts and wicks are a daily problem for anyone using a stop-loss. Confirmation stops exist on CEX bots, not on-chain.
- **Craft:** 10 end-to-end tests, one-command deploy, address sync, a smoke test, docs and a designed app.

## Before you submit
- Remember the ground rules: everything built during the event, public repo, timestamps (not block counts) for timers on Base Sepolia. Pinfall uses `block.timestamp` for the count.
- `resumeCron()` if you paused it, `reset()` the pool to $3,000, and top up lREACT + book ETH so judges can try it.
