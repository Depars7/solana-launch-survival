# First72 — Solana Launch Survival

**Most new Solana pools die within days. Which ones are built to survive?**

A transparent 0–100 **survival score** for brand-new Solana DEX pools, built on
[CoinGecko Onchain](https://www.coingecko.com/en/api) data for the
**CoinGecko × Superteam Long Tail hackathon**.

![Solana Launch Survival dashboard](assets/dashboard.png)

**Live demo:** https://depars7.github.io/solana-launch-survival/

Data powered by [CoinGecko](https://www.coingecko.com).

![Survival leaderboard with band filters](assets/leaderboard.png)

![Pool detail with the five-component score breakdown](assets/pool-detail.png)

![Methodology: published formulas for every component](assets/methodology.png)

## The problem

Solana launches thousands of tokens a day. Launchpad feeds rank them by hype —
volume spikes, bonding-curve progress, social noise — which is exactly the
signal that peaks right before a pool dies. A trader or researcher who wants to
know *"is this pool structurally sound?"* has to manually cross-check reserve,
FDV, buy/sell counts, age, and price path for every candidate. Nobody does that
for 40 pools an hour, so most people ape first and read later.

## The solution

Solana Launch Survival screens the newest Solana pools and scores each one's
**structure, not hype**, on a fixed, published formula. Every point is
explained in the UI; anyone can recompute any score from the snapshot JSON in
this repo. Red flags (thin liquidity, untested exit, extreme moves, heavy
churn) are shown next to the score but never secretly change it.

## How the score works (0–100)

| Component | Max | What it measures |
|---|---|---|
| Liquidity depth | 35 | Absolute reserve (log-scaled toward $250K) + reserve relative to FDV |
| Trading activity | 25 | 24h volume, absolute and relative to FDV, log-scaled |
| Buy/sell balance | 15 | Peaks at ~55% buys; falls to zero at either one-sided extreme |
| Age survived | 15 | Linear in hours lived, capped at 72h |
| Price stability | 10 | Full marks flat; zero at a ±200% 24h move |

Bands: **Resilient ≥60** · **Watch 45–59** · **Fragile <45**. Bands describe
structure, never future price. Full formulas are in the dashboard's
Methodology section and in [`scripts/fetch_snapshot.py`](scripts/fetch_snapshot.py).

## How Coingecko API is used

The CoinGecko Onchain API is the single data source and the core of the
product. One endpoint — `GET /onchain/pools/megafilter` with
`networks=solana`, `pool_created_hour_max=72`, `reserve_in_usd_min=5000`,
`fdv_usd_min=10000`, `fdv_usd_max=2000000`, sorted by 24h volume — returns
reserve, FDV, volume, buy/sell transactions, unique traders, pool creation
time, and price changes for every candidate pool. Two pages = 40 pools
screened, top 20 by score displayed. Creation time drives the 72-hour age
filter and the age component; reserve and FDV drive the liquidity/FDV
component; volume, buy/sell counts, and price change feed the remaining
components. The 0–100 survival score is computed by this project from those
fields — it is not a CoinGecko field. Pool detail links go to
[GeckoTerminal](https://www.geckoterminal.com/solana/pools) and Solscan.

Data powered by [CoinGecko](https://www.coingecko.com).

## How Solana is used

Solana is the chain being screened: the long tail of new Solana DEX pools
(PumpSwap, Meteora, Raydium, …) where launches live or die in their first
72 hours. The dashboard ranks only Solana pools, links each pool to its
GeckoTerminal pool page and its token on Solscan, and gives Solana traders
and analysts a fast structural screen before they commit capital or research
time. No wallet connection is required — the integration is Solana onchain
pool data via CoinGecko Onchain.

## Architecture: snapshot, not live calls

```
CoinGecko Onchain API ──(maintainer runs scripts/fetch_snapshot.py, key in env)──▶ data/snapshot.json
                                                                                        │
                                              static site (index.html + styles.css + app.js) ──▶ GitHub Pages
```

The site is fully static (no framework, no build step, no backend) and serves a
timestamped `data/snapshot.json`. This is deliberate:

- **The API key never reaches the browser or this repo.** It lives only in the
  maintainer's environment when refreshing the snapshot (2 API credits/run).
- The page is fast, cacheable, and works on any static host.
- A snapshot is honest about freshness: the timestamp is printed in the hero,
  and the Limits section says plainly that pools can die minutes later.

Trade-off: data is as fresh as the last refresh, not real-time. A production
version would refresh on a schedule (e.g. hourly GitHub Actions with the key in
repo secrets) — the script already supports that pattern unchanged.

## Setup

Run it locally — no dependencies, no build step:

```bash
git clone https://github.com/Depars7/solana-launch-survival.git
cd solana-launch-survival
python3 -m http.server 8000
# open http://localhost:8000
```

No dependencies, no build. (Opening `index.html` as a `file://` URL won't load
the JSON snapshot — use any static server.)

### Refresh the data (optional)

```bash
cp .env.example .env   # then put your own CoinGecko Pro key in .env
export $(cat .env | xargs)
python3 scripts/fetch_snapshot.py
```

This rewrites `data/snapshot.json` with a fresh timestamp. Never commit `.env`
(it is gitignored).

## Features

- Top-3 spotlight cards with score rings
- 20-pool leaderboard: filter by risk band or red flags, search, 5 sort orders
- Click any pool for its full component breakdown, red flags, pool facts, and
  GeckoTerminal / Solscan links (deep-linkable via `#pool=<address>`)
- Methodology with exact formulas, data pipeline, and honest limits
- Responsive, keyboard-accessible rows, zero external requests besides links

## Honest limits

- Snapshot, not a live feed. Structure only — it cannot see malicious
  contracts, unlocked LP, insider wallets, or sophisticated wash trading.
- Reserve/FDV are as reported by CoinGecko Onchain; on some launchpad pools
  reserve exceeds FDV, which the log scaling deliberately dampens.
- Survival ≠ profit.

## Disclaimer

Not financial advice. Educational screening tool built for the CoinGecko ×
Superteam Long Tail hackathon. Most newly launched tokens go to zero — never
risk money you cannot afford to lose.

## License

[MIT](LICENSE)
