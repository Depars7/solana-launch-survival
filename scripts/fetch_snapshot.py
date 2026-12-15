#!/usr/bin/env python3
"""Refresh data/snapshot.json from the CoinGecko Onchain API.

Usage:
    COINGECKO_API_KEY=your_pro_key python3 scripts/fetch_snapshot.py

The key is read from the environment only. It is never written to disk,
never printed, and never needed by the static frontend — the site serves
the frozen snapshot this script produces. Costs 2 API credits per run
(two megafilter pages of 20 pools).
"""
import json, math, os, statistics, sys, urllib.request
from datetime import datetime, timezone

KEY = os.environ.get("COINGECKO_API_KEY")
if not KEY:
    sys.exit("Set COINGECKO_API_KEY in your environment first (see .env.example).")

def fetch(page):
    url = ("https://pro-api.coingecko.com/api/v3/onchain/pools/megafilter"
           "?networks=solana&pool_created_hour_max=72&reserve_in_usd_min=5000"
           "&fdv_usd_min=10000&fdv_usd_max=2000000&sort=h24_volume_usd_desc"
           f"&include=base_token,quote_token,dex&page={page}")
    req = urllib.request.Request(url, headers={"x-cg-pro-api-key": KEY, "accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

def score_pool(a, now):
    fdv = float(a.get("fdv_usd") or 0); res = float(a.get("reserve_in_usd") or 0)
    vol = float((a.get("volume_usd") or {}).get("h24") or 0)
    tx = (a.get("transactions") or {}).get("h24") or {}
    buys, sells = tx.get("buys", 0), tx.get("sells", 0)
    ch = float(((a.get("price_change_percentage") or {}).get("h24")) or 0)
    created = datetime.fromisoformat(a["pool_created_at"].replace("Z", "+00:00"))
    age_h = max((now - created).total_seconds() / 3600, 0)
    c_liq = min(res / 250000, 1) * 18 + min(math.log10(1 + res / fdv * 3), 1) * 17
    c_act = min(math.log10(max(vol, 1)) / 7, 1) * 15 + min(math.log10(1 + vol / fdv) / 2.5, 1) * 10
    c_bal = 15 * max(0.0, 1 - abs(buys / max(buys + sells, 1) - 0.55) / 0.45)
    c_age = min(age_h, 72) / 72 * 15
    c_stab = max(0.0, 10 - abs(ch) / 20)
    return fdv, res, vol, tx, ch, age_h, (c_liq, c_act, c_bal, c_age, c_stab)

def main():
    now = datetime.now(timezone.utc)
    pages = [fetch(1), fetch(2)]
    inc, seen = {}, {}
    for j in pages:
        for x in j.get("included", []):
            inc[(x["type"], x["id"])] = x["attributes"]
        for p in j["data"]:
            seen[p["attributes"]["address"]] = p
    rows = []
    for p in seen.values():
        a, rel = p["attributes"], p.get("relationships", {})
        def tok(k):
            d = rel.get(k, {}).get("data", {})
            return inc.get((d.get("type"), d.get("id")), {})
        bt, qt, dex = tok("base_token"), tok("quote_token"), tok("dex")
        fdv, res, vol, tx, ch, age_h, comps = score_pool(a, now)
        if fdv <= 0 or res <= 0:
            continue
        buys, sells = tx.get("buys", 0), tx.get("sells", 0)
        buyers, sellers = tx.get("buyers", 0), tx.get("sellers", 0)
        score = round(sum(comps))
        flags = []
        if res / fdv < 0.05: flags.append("Thin liquidity vs FDV (<5%)")
        if buys > 0 and sells / max(buys, 1) < 0.05: flags.append("Almost no sells — exit not yet tested")
        if abs(ch) > 200: flags.append("Extreme 24h move (>200%)")
        if age_h < 6: flags.append("Under 6 hours old")
        if vol / fdv > 50: flags.append("Volume >50x FDV — heavy churn")
        if sellers > 0 and buyers / max(sellers, 1) > 75: flags.append("Buyers vastly outnumber sellers")
        rows.append(dict(
            name=a.get("name", "?"), symbol=bt.get("symbol", ""), token_name=bt.get("name", ""),
            quote=qt.get("symbol", ""), dex=dex.get("name") or rel.get("dex", {}).get("data", {}).get("id", ""),
            address=a["address"], token_address=bt.get("address") or "",
            price_usd=float(a.get("base_token_price_usd") or 0),
            fdv=round(fdv), liquidity=round(res), volume24h=round(vol),
            buys=buys, sells=sells, buyers=buyers, sellers=sellers,
            change24h=round(ch, 2),
            change1h=round(float(((a.get("price_change_percentage") or {}).get("h1")) or 0), 2),
            age_hours=round(age_h, 1), created_at=a["pool_created_at"],
            liq_fdv_pct=round(res / fdv * 100, 1), vol_fdv=round(vol / fdv, 2),
            score=score,
            components=dict(zip(["liquidity", "activity", "balance", "age", "stability"],
                                [round(c, 1) for c in comps])),
            flags=flags,
            band="resilient" if score >= 60 else "watch" if score >= 45 else "fragile"))
    rows.sort(key=lambda r: -r["score"])
    top = rows[:20]
    snap = dict(
        generated_at=now.isoformat().replace("+00:00", "Z"),
        source="CoinGecko Onchain API (Pro) — GET /onchain/pools/megafilter",
        filters=dict(network="solana", max_age_hours=72, min_liquidity_usd=5000,
                     fdv_usd=[10000, 2000000], sort="h24_volume_usd_desc"),
        screened=len(rows), shown=len(top),
        stats=dict(median_score=statistics.median([r["score"] for r in top]),
                   median_liquidity=round(statistics.median([r["liquidity"] for r in top])),
                   total_volume24h=sum(r["volume24h"] for r in top),
                   resilient=sum(1 for r in top if r["band"] == "resilient"),
                   watch=sum(1 for r in top if r["band"] == "watch"),
                   fragile=sum(1 for r in top if r["band"] == "fragile")),
        pools=top)
    out = os.path.join(os.path.dirname(__file__), "..", "data", "snapshot.json")
    with open(out, "w") as f:
        json.dump(snap, f, indent=1)
    print(f"Wrote {out}: {len(rows)} screened, top {len(top)}, best {top[0]['name']} ({top[0]['score']})")

if __name__ == "__main__":
    main()
