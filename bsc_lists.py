#!/usr/bin/env python3
"""ATLAS BSC list snapshot generator (repo build step).

Precomputes 热门/新池子/成交量/涨幅榜 (100+ deduped each) into
site/bsc/lists.json so the client renders tab switches instantly from a
static file, then live-refreshes in the background. Runs on every Pages
build (hourly cron + pushes). Never breaks the main build: on fetch
failure it falls back to the previously published lists.json per list,
and only writes when at least one list has data.
"""
import json
import time
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

BJ = ZoneInfo("Asia/Shanghai")
OUT = Path(__file__).parent / "site" / "bsc" / "lists.json"
PREV_URL = "https://ibrucewu.github.io/daily-market-dashboard/bsc/lists.json"
API = "https://api.geckoterminal.com/api/v2/networks/bsc/{}?page={}&include=base_token"
ENDPOINTS = {
    "trending": ("trending_pools", 10),
    "new": ("new_pools", 10),
    "volume": ("pools?sort=h24_volume_usd_desc", 10),
    "txns": ("pools?sort=h24_tx_count_desc", 6),
}


def fetch_page(path, page, tries=3):
    sep = "&" if "?" in path else "?"
    url = f"https://api.geckoterminal.com/api/v2/networks/bsc/{path}{sep}page={page}&include=base_token"
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json",
                                                        "User-Agent": "ATLAS-BSC-Lists/1.0"})
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001 - retry with backoff, then give up page
            last = e
            time.sleep(3 * (i + 1))
    print("bsc_lists page failed:", path, page, last)
    return None


def normalize(payload):
    inc = {i["id"]: i.get("attributes", {}) for i in payload.get("included", [])}
    out = []
    for p in payload.get("data", []):
        a = p.get("attributes", {})
        bt_id = (((p.get("relationships") or {}).get("base_token") or {}).get("data") or {}).get("id", "")
        bt = inc.get(bt_id, {})
        tx = (a.get("transactions") or {}).get("h24") or {}
        out.append({
            "name": a.get("name"), "address": a.get("address"),
            "price": a.get("base_token_price_usd"),
            "chg": {k: (a.get("price_change_percentage") or {}).get(k) for k in ("m5", "h1", "h6", "h24")},
            "vol24h": (a.get("volume_usd") or {}).get("h24"),
            "liq": a.get("reserve_in_usd"), "fdv": a.get("fdv_usd"),
            "mcap": a.get("market_cap_usd") or a.get("fdv_usd"),
            "created": a.get("pool_created_at"),
            "buys": tx.get("buys"), "sells": tx.get("sells"),
            "buyers": tx.get("buyers"), "sellers": tx.get("sellers"),
            "tokenAddr": bt_id.replace("bsc_", "", 1),
            "tokenName": bt.get("name", ""),
            "tokenSym": bt.get("symbol") or (a.get("name") or "").split("/")[0].strip(),
            "icon": bt.get("image_url", ""),
        })
    return out


def fnum(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def absurd(p):
    return abs(fnum((p.get("chg") or {}).get("h24"))) > 1000 and fnum(p.get("liq")) < 50000


def score(p):
    return (-1e15 if absurd(p) else 0) + fnum(p.get("liq")) * 1e6 + fnum(p.get("vol24h"))


def dedupe(rows):
    """One row per token contract, then collapse same-symbol clones; keep best pool."""
    by_key, order = {}, []
    for p in rows:
        key = (p.get("tokenAddr") or p.get("address") or "").lower()
        if not key:
            continue
        if key not in by_key:
            by_key[key] = p
            order.append(key)
        elif score(p) > score(by_key[key]):
            by_key[key] = p
    seen, ord2 = {}, []
    for p in (by_key[k] for k in order):
        sym = (p.get("tokenSym") or "").lstrip("$").upper()
        if not sym:
            ord2.append(p)
            continue
        if sym not in seen:
            seen[sym] = p
            ord2.append(sym)
        elif score(p) > score(seen[sym]):
            seen[sym] = p
    return [seen[x] if isinstance(x, str) else x for x in ord2]


def collect(path, pages):
    rows = []
    for page in range(1, pages + 1):
        payload = fetch_page(path, page)
        if payload:
            rows.extend(normalize(payload))
        if len(dedupe(rows)) >= 130:
            break
        time.sleep(1.0)
    return rows


def previous_lists():
    try:
        req = urllib.request.Request(PREV_URL, headers={"User-Agent": "ATLAS-BSC-Lists/1.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            return (json.load(r) or {}).get("lists") or {}
    except Exception:  # noqa: BLE001
        return {}


def main():
    raw = {k: collect(path, pages) for k, (path, pages) in ENDPOINTS.items()}
    lists = {
        "trending": dedupe(raw["trending"]),
        "new": sorted(dedupe(raw["new"]), key=lambda p: p.get("created") or "", reverse=True),
        "volume": sorted(dedupe(raw["volume"]), key=lambda p: fnum(p.get("vol24h")), reverse=True),
    }
    gain_pool = dedupe(raw["trending"] + raw["volume"] + raw["txns"])
    lists["gainers"] = sorted(
        [p for p in gain_pool if fnum(p.get("liq")) >= 10000 and abs(fnum((p.get("chg") or {}).get("h24"))) <= 1000],
        key=lambda p: fnum((p.get("chg") or {}).get("h24")), reverse=True)
    prev = previous_lists()
    for k in list(lists):
        if len(lists[k]) < 120 and prev.get(k):
            merged = dedupe(lists[k] + prev[k])
            if k == "gainers":
                merged = [p for p in merged if abs(fnum((p.get("chg") or {}).get("h24"))) <= 1000]
                merged.sort(key=lambda p: fnum((p.get("chg") or {}).get("h24")), reverse=True)
            print(f"bsc_lists {k}: {len(lists[k])} fresh, merged with previous -> {len(merged)}")
            lists[k] = merged
        if k == "new":  # pool-age order must survive prev-merge
            lists[k].sort(key=lambda p: p.get("created") or "", reverse=True)
        if k == "volume":
            lists[k].sort(key=lambda p: fnum(p.get("vol24h")), reverse=True)
        lists[k] = lists[k][:160]
    if not any(lists.values()):
        print("bsc_lists: no data, snapshot not written")
        return
    now = datetime.now(BJ)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "generatedAt": now.isoformat(timespec="seconds"),
        "generatedAtBj": now.strftime("%Y-%m-%d %H:%M"),
        "source": "GeckoTerminal",
        "lists": lists,
    }, ensure_ascii=False, separators=(",", ":")))
    print("bsc_lists:", {k: len(v) for k, v in lists.items()}, "at", now.isoformat(timespec="seconds"))


if __name__ == "__main__":
    main()
