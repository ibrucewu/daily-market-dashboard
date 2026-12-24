#!/usr/bin/env python3
"""ATLAS BSC Web3 daily brief snapshot generator (repo-only, no external service).

Editions (Beijing): 01:30 night / 07:30 morning / 13:30 noon / 19:30 evening.
Writes a frozen snapshot per edition to site/bsc/brief/<date>-<edition>.json
plus latest.json. Idempotent: if the current edition snapshot already exists,
exits without changes (redundant +10/+25min cron runs are backfill checks).
If a run is late (GitHub cron delay), it still generates the *current* edition
and records the real generatedAt/dataAsOf — never mislabels date/edition.
Pure data description, no investment advice.
"""
import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

BJ = ZoneInfo("Asia/Shanghai")
EDITIONS = [(1, 30, "night", "夜报"), (7, 30, "morning", "早报"),
            (13, 30, "noon", "午报"), (19, 30, "evening", "晚报")]
OUT_DIR = Path(__file__).parent / "site" / "bsc" / "brief"
API = "https://api.geckoterminal.com/api/v2/networks/bsc/{}?page=1&include=base_token"


def edition_at(now_bj):
    """Return (edition_start_bj, slug, name) for the edition current at now_bj."""
    cands = []
    for off in (-1, 0, 1):
        for h, m, slug, name in EDITIONS:
            d = (now_bj + timedelta(days=off)).replace(hour=h, minute=m, second=0, microsecond=0)
            cands.append((d, slug, name))
    cands.sort(key=lambda c: c[0])
    cur = cands[0]
    for c in cands:
        if c[0] <= now_bj:
            cur = c
    return cur


def fetch(path, tries=3):
    url = API.format(path)
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json",
                                                        "User-Agent": "ATLAS-BSC-Brief/1.0"})
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001 - retry then raise
            last = e
            time.sleep(2 * (i + 1))
    raise last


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
            "liq": a.get("reserve_in_usd"), "mcap": a.get("market_cap_usd") or a.get("fdv_usd"),
            "created": a.get("pool_created_at"),
            "buys": tx.get("buys"), "sells": tx.get("sells"),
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


def fmt_usd(v):
    v = fnum(v)
    if v == 0:
        return "—"
    if v >= 1e9:
        return f"${v/1e9:.2f}B"
    if v >= 1e6:
        return f"${v/1e6:.2f}M"
    if v >= 1e3:
        return f"${v/1e3:.1f}K"
    return f"${v:.2f}"


def fmt_pct(v):
    v = fnum(v)
    return f"{v:+.2f}%"


def age_label(iso, now):
    try:
        created = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except Exception:
        return "—"
    s = (now - created).total_seconds()
    if s < 3600:
        return f"{max(1, round(s/60))}分钟"
    if s < 86400:
        return f"{round(s/3600)}小时"
    if s < 86400 * 30:
        return f"{round(s/86400)}天"
    return f"{round(s/86400/30)}个月"


def main(argv=None):
    argv = argv or sys.argv[1:]
    force = "--force" in argv
    now_bj = datetime.now(BJ)
    start, slug, name = edition_at(now_bj)
    date = start.strftime("%Y-%m-%d")
    edition_key = f"{date}:{name}"
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_file = OUT_DIR / f"{date}-{slug}.json"
    if out_file.exists() and not force:
        print(f"edition {edition_key} snapshot exists, nothing to do")
        return 0
    # Frozen across builds: reuse the already-published snapshot for this edition
    # verbatim instead of regenerating with newer data on every hourly build.
    published_url = os.environ.get(
        "BSC_BRIEF_PUBLISHED_URL",
        "https://ibrucewu.github.io/daily-market-dashboard/bsc/brief/latest.json")
    if published_url and not force:
        try:
            req = urllib.request.Request(published_url, headers={"User-Agent": "ATLAS-BSC-Brief/1.0"})
            with urllib.request.urlopen(req, timeout=15) as r:
                published = json.load(r)
            if published.get("edition") == edition_key and published.get("secs"):
                text = json.dumps(published, ensure_ascii=False, indent=1)
                out_file.write_text(text + "\n", encoding="utf-8")
                (OUT_DIR / "latest.json").write_text(text + "\n", encoding="utf-8")
                print(f"reused published frozen snapshot for {edition_key}")
                return 0
        except Exception as e:  # noqa: BLE001 - fall through to generation
            print(f"published snapshot reuse skipped: {e}")
    trend = normalize(fetch("trending_pools"))
    # volume-sorted pools endpoint needs sort param; fetch() appends page/include
    vol = normalize(fetch_volume())
    try:
        newp = normalize(fetch("new_pools"))
    except Exception:
        newp = []
    merged = {}
    for x in trend + vol:
        if x["address"]:
            merged[x["address"].lower()] = x
    lst = list(merged.values())
    liquid = [x for x in lst if fnum(x["liq"]) >= 100000 and abs(fnum(x["chg"]["h24"])) <= 500]
    gainers = sorted(liquid, key=lambda x: fnum(x["chg"]["h24"]), reverse=True)[:5]
    losers = sorted(liquid, key=lambda x: fnum(x["chg"]["h24"]))[:5]
    top_vol = sorted(lst, key=lambda x: fnum(x["vol24h"]), reverse=True)[:5]
    up = sum(1 for x in lst if fnum(x["chg"]["h24"]) > 0)
    down = sum(1 for x in lst if fnum(x["chg"]["h24"]) < 0)
    total_vol = sum(fnum(x["vol24h"]) for x in lst)
    now_utc = datetime.now(ZoneInfo("UTC"))

    def line(p):
        return (f"{p['tokenSym']} 24h {fmt_pct(p['chg']['h24'])}，"
                f"市值 {fmt_usd(p['mcap'])}，流动性 {fmt_usd(p['liq'])}")

    secs = [
        {"t": "数据小结", "items": [
            f"样本池子 {len(lst)} 个（热门+成交量合并去重），24h 上涨 {up} 个、下跌 {down} 个。",
            f"样本 24h 成交额合计 {fmt_usd(total_vol)}。新池子样本 {len(newp)} 个（最近一页）。"]},
        {"t": "24h 涨幅靠前（流动性 ≥ $100K）", "items": [line(p) for p in gainers]},
        {"t": "24h 跌幅靠前（流动性 ≥ $100K）", "items": [line(p) for p in losers]},
        {"t": "24h 成交额靠前", "items": [
            f"{p['tokenSym']} 成交额 {fmt_usd(p['vol24h'])}，24h {fmt_pct(p['chg']['h24'])}" for p in top_vol]},
        {"t": "新池子（最近一页前 5）", "items": [
            f"{p['tokenSym']} 池龄 {age_label(p['created'], now_utc)}，流动性 {fmt_usd(p['liq'])}，"
            f"24h {fmt_pct(p['chg']['h24'])}" for p in newp[:5]]},
    ]
    snap = {
        "edition": edition_key,
        "editionSlug": slug,
        "editionName": name,
        "editionStartBeijing": start.strftime("%Y-%m-%d %H:%M"),
        "timezone": "Asia/Shanghai",
        "generatedAt": now_utc.isoformat(),
        "dataAsOf": now_utc.isoformat(),
        "source": "GeckoTerminal",
        "secs": secs,
    }
    text = json.dumps(snap, ensure_ascii=False, indent=1)
    out_file.write_text(text + "\n", encoding="utf-8")
    (OUT_DIR / "latest.json").write_text(text + "\n", encoding="utf-8")
    # prune: keep newest 28 edition files
    files = sorted([f for f in OUT_DIR.glob("*.json") if f.name != "latest.json"])
    for f in files[:-28]:
        f.unlink()
    print(f"wrote {out_file.name} edition={edition_key} generatedAt={snap['generatedAt']}")
    return 0


def fetch_volume():
    url = ("https://api.geckoterminal.com/api/v2/networks/bsc/pools"
           "?page=1&sort=h24_volume_usd_desc&include=base_token")
    last = None
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json",
                                                        "User-Agent": "ATLAS-BSC-Brief/1.0"})
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2 * (i + 1))
    raise last


if __name__ == "__main__":
    raise SystemExit(main())
