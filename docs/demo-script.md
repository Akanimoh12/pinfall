# Pinfall: 2-minute demo script

**Setup before recording:** price reset to $3,000 (Arena → *Reset price*), cron running, wallet on Unichain Sepolia with test tokens, one open stop: 1 mWETH, line 3% under (~$2,910), count 3s, floor ~$2,400. Tabs open: landing page, Arena (Live), Uniscan, Reactscan.

Total ≈ 2:00. Spoken words in **bold**, what to show in *italics*.

---

### 0:00 – 0:15 · The hook
*Landing page hero. Let the slideshow turn once.*

**"Every on-chain stop-loss sells the moment price touches your line. Markets wick. Price dips for one second, your stop sells at the bottom, and price comes right back. Pinfall fixes that. Wicks don't count."**

### 0:15 – 0:35 · The rule
*Scroll to "A sale needs a full count", then the ring section.*

**"You set a line, a count (say three seconds) and a floor. If price stays under your line for the full count, Pinfall sells. If it bounces back first, that's a kick-out, and you stay in. Like a pin in wrestling: it only counts at three."**

### 0:35 – 1:05 · A wick
*Arena → Live on testnet. Click "Throw a wick". Sign both transactions.*

**"This is live on Unichain Sepolia. I'll throw a wick: the pool drops 8%, then bounces a second later."**
*Point at the stop card: it shows armed, the timer starts.*
**"Reactive saw the dip and armed my stop… and the bounce disarmed it. Kick-out. I'm still in. A normal stop would have sold me at the bottom."**

### 1:05 – 1:35 · A real crash
*Click "Real crash". Watch the count.*

**"Now a real crash, and it stays down. One… two… three. Sold."**
*Click "Open the match" → the timeline. Click the Pinned tx → Uniscan.*
**"Every step is on-chain: the stop, the arm, the sale, each with a transaction link. The callbacks come from Reactive Network."**
*Flash Reactscan: the reactive contract's transactions.*

### 1:35 – 1:55 · Why it needs Omni
*Show the architecture slide or README diagram.*

**"A Uniswap hook can't tell time. It only runs when someone trades. Pinfall's referee lives on Reactive Omni, watches the pool, and uses Reactive's every-block cron as its clock. On the old 7-second blocks a three-second count was impossible. On Omni's one-second blocks it's real. And the book re-checks the live price and time itself before it sells, with your floor as a hard limit."**

### 1:55 – 2:00 · Close
*Landing CTA.*

**"Pinfall. Wicks don't count. Grab test tokens and step into the ring."**

---

### Recording tips
- Record at 1080p, browser zoom 90%, hide bookmarks.
- If a callback takes a few seconds, keep talking about the rule. Don't cut.
- Keep the final video **under 3:00** (buildathon rule). 2:00 is the target.
