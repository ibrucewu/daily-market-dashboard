#!/usr/bin/env python3
"""Build-time BSC USDT subscription index generator.

Scans confirmed USDT transfers to the frozen ATLAS payment address on BSC
and publishes a privacy-preserving index (SHA-256(address.lower()) -> expiry)
to site/api/v1/subscribers.json so cross-device recovery works for a full year
without depending on large client-side eth_getLogs scans.

- With BSCSCAN_API_KEY / ETHERSCAN_API_KEY: uses Etherscan V2 (chainid=56) to
  backfill full history once, then scans incrementally with a small reorg overlap.
- Without an API key (or if Etherscan fails): falls back to bounded chunked
  eth_getLogs against public BSC RPC nodes and merges into the previous index.
- On total failure: preserves the previously published index untouched so
  existing subscribers are never wiped.
"""
import hashlib
import json
import os
import re
import tempfile
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

PAY_ADDRESS = "0x4E114713DdC00fd36F74ca8771079DC8d32b1145"
PAY_ADDRESS_SHA256 = "c73a14a4d42847f82ab6494c83a1c447b88c5c342e67325624d592bc190fae5d"
USDT_BSC = "0x55d398326f99059ff775485246999027b3197955"
TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
COUPON_WEI = 199 * 10**16
LEGACY_WEI = 10**18
PRICE_CHANGE_AT = datetime.fromisoformat("2026-12-25T02:55:00+08:00")
BJ = ZoneInfo("Asia/Shanghai")
OUT = Path(__file__).parent / "site" / "api" / "v1" / "subscribers.json"
PREV_URL = (
    os.environ.get("PREVIOUS_SUBSCRIBERS_URL")
    or "https://ibrucewu.github.io/daily-market-dashboard/api/v1/subscribers.json"
)
BSC_RPCS = ("https://bsc-rpc.publicnode.com", "https://bsc-dataseed.binance.org")
RPC_CHUNK_BLOCKS = 5000
RPC_MAX_LOOKBACK = 45000
REORG_OVERLAP = 200
GRACE_DAYS = 90
MAX_TX_IDS = 32
MAX_ETHERSCAN_PAGES = 20
ETHERSCAN_PAGE_SIZE = 1000

_ADDR_RE = re.compile(r"^0x[0-9a-fA-F]{40}$")
_HASH64_RE = re.compile(r"^[0-9a-f]{64}$")
_TX_RE = re.compile(r"^0x[0-9a-fA-F]{64}$")


def verify_pay_address():
    """Verify the hardcoded payment address matches its pinned SHA-256 digest."""
    digest = hashlib.sha256(PAY_ADDRESS.lower().encode("ascii")).hexdigest()
    return digest == PAY_ADDRESS_SHA256


def hash_address(addr):
    """Return lowercase 64-hex SHA-256 digest of a normalized wallet address."""
    return hashlib.sha256(addr.lower().encode("ascii")).hexdigest()


def hash_tx(tx_hash):
    """Return short SHA-256 fingerprint of a transaction hash for deduplication."""
    return hashlib.sha256(tx_hash.lower().encode("ascii")).hexdigest()[:16]


def add_one_year(dt):
    """Add one calendar year in UTC (handles Feb 29 -> Feb 28)."""
    utc = dt.astimezone(timezone.utc)
    try:
        return utc.replace(year=utc.year + 1)
    except ValueError:
        return utc.replace(year=utc.year + 1, day=28)


def is_eligible_payment(amount_wei, paid_at):
    """Check current (coupon/full) or grandfathered pre-change payment eligibility."""
    if not isinstance(amount_wei, int) or amount_wei <= 0:
        return False
    return amount_wei >= COUPON_WEI or (amount_wei >= LEGACY_WEI and paid_at < PRICE_CHANGE_AT)


def _pad_topic(addr):
    return "0x" + addr.lower().removeprefix("0x").rjust(64, "0")


def _parse_iso_utc(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _format_utc(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def _normalize_previous(previous):
    if not isinstance(previous, dict):
        return {
            "version": 1,
            "updated": "",
            "lastBlock": 0,
            "fullHistorySynced": False,
            "source": "init",
            "count": 0,
            "subscribers": {},
        }
    clean = {}
    raw_subs = previous.get("subscribers")
    if isinstance(raw_subs, dict):
        for key, entry in raw_subs.items():
            if not isinstance(key, str) or not _HASH64_RE.match(key):
                continue
            if not isinstance(entry, dict):
                continue
            expiry = _parse_iso_utc(entry.get("expiry"))
            paid_at = _parse_iso_utc(entry.get("paidAt")) or expiry
            if expiry is None:
                continue
            txs = entry.get("txs")
            if isinstance(txs, list):
                tx_list = [str(t) for t in txs if isinstance(t, str) and t][-MAX_TX_IDS:]
            else:
                tx_list = []
            clean[key] = {
                "expiry": expiry,
                "paidAt": paid_at,
                "txs": tx_list,
            }
    try:
        last_block = max(0, int(previous.get("lastBlock") or 0))
    except (TypeError, ValueError):
        last_block = 0
    return {
        "version": 1,
        "updated": previous.get("updated") if isinstance(previous.get("updated"), str) else "",
        "lastBlock": last_block,
        "fullHistorySynced": bool(previous.get("fullHistorySynced")),
        "source": previous.get("source") if isinstance(previous.get("source"), str) else "previous",
        "subscribers": clean,
    }


def merge_payments(previous, payments, now, last_block, source, full_history_synced):
    """Merge verified on-chain payments into prior subscriber map without double-counting."""
    now_utc = now.astimezone(timezone.utc)
    cutoff = now_utc - timedelta(days=GRACE_DAYS)
    prev = _normalize_previous(previous)
    subs = {
        key: {"expiry": val["expiry"], "paidAt": val["paidAt"], "txs": list(val["txs"])}
        for key, val in prev["subscribers"].items()
    }
    pay_lower = PAY_ADDRESS.lower()
    usdt_lower = USDT_BSC.lower()

    def sort_key(p):
        paid_at = p.get("paid_at")
        if isinstance(paid_at, str):
            paid_at = _parse_iso_utc(paid_at)
        return (
            paid_at.astimezone(timezone.utc) if isinstance(paid_at, datetime) else datetime.min.replace(tzinfo=timezone.utc),
            int(p.get("block_number") or 0),
            str(p.get("tx_hash") or "").lower(),
        )

    for p in sorted(payments or [], key=sort_key):
        if not isinstance(p, dict):
            continue
        sender = str(p.get("from") or "")
        recipient = str(p.get("to") or "")
        contract = p.get("contract")
        tx_hash = str(p.get("tx_hash") or "")
        if not _ADDR_RE.match(sender) or recipient.lower() != pay_lower:
            continue
        if contract is not None and str(contract).lower() != usdt_lower:
            continue
        if not _TX_RE.match(tx_hash):
            continue
        paid_at = p.get("paid_at")
        if isinstance(paid_at, str):
            paid_at = _parse_iso_utc(paid_at)
        if not isinstance(paid_at, datetime):
            continue
        paid_at_utc = paid_at.astimezone(timezone.utc)
        try:
            amount_wei = int(p.get("amount_wei"))
        except (TypeError, ValueError):
            continue
        if not is_eligible_payment(amount_wei, paid_at_utc):
            continue

        key = hash_address(sender)
        tx_id = hash_tx(tx_hash)
        entry = subs.get(key)
        if entry and tx_id in entry["txs"]:
            continue
        if entry:
            base = max(entry["expiry"], paid_at_utc)
            new_expiry = add_one_year(base)
            new_paid_at = max(entry["paidAt"], paid_at_utc)
            txs = (entry["txs"] + [tx_id])[-MAX_TX_IDS:]
            subs[key] = {"expiry": new_expiry, "paidAt": new_paid_at, "txs": txs}
        else:
            subs[key] = {
                "expiry": add_one_year(paid_at_utc),
                "paidAt": paid_at_utc,
                "txs": [tx_id],
            }

    kept = {}
    active_count = 0
    for key in sorted(subs):
        entry = subs[key]
        if entry["expiry"] < cutoff:
            continue
        if entry["expiry"] > now_utc:
            active_count += 1
        kept[key] = {
            "expiry": _format_utc(entry["expiry"]),
            "paidAt": _format_utc(entry["paidAt"]),
            "txs": entry["txs"],
        }

    try:
        merged_last_block = max(prev["lastBlock"], int(last_block or 0))
    except (TypeError, ValueError):
        merged_last_block = prev["lastBlock"]

    return {
        "version": 1,
        "updated": now.isoformat(timespec="seconds"),
        "lastBlock": merged_last_block,
        "fullHistorySynced": bool(full_history_synced),
        "source": source,
        "count": active_count,
        "subscribers": kept,
    }


def _default_fetch_json(url, timeout=20):
    req = urllib.request.Request(
        url,
        headers={"Accept": "application/json", "User-Agent": "ATLAS-Subscribers/1.0"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def _default_rpc_call(method, params, timeout=20):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode("utf-8")
    last_err = None
    for rpc_url in BSC_RPCS:
        try:
            req = urllib.request.Request(
                rpc_url,
                data=body,
                headers={
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "User-Agent": "ATLAS-Subscribers/1.0",
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.load(resp)
            if not isinstance(data, dict) or data.get("error"):
                raise RuntimeError(f"RPC error from {rpc_url}: {data.get('error') if isinstance(data, dict) else data}")
            return data.get("result")
        except Exception as exc:  # noqa: BLE001
            last_err = exc
    raise RuntimeError(f"All BSC RPC endpoints failed for {method}: {last_err}")


def fetch_etherscan_v2(api_key, start_block, fetch_json=_default_fetch_json):
    """Fetch incoming USDT Transfer events on BSC via Etherscan V2 API."""
    payments = []
    max_block = max(0, int(start_block or 0))
    pay_lower = PAY_ADDRESS.lower()
    usdt_lower = USDT_BSC.lower()

    for page in range(1, MAX_ETHERSCAN_PAGES + 1):
        params = urllib.parse.urlencode({
            "chainid": "56",
            "module": "account",
            "action": "tokentx",
            "contractaddress": USDT_BSC,
            "address": PAY_ADDRESS,
            "startblock": str(max(0, int(start_block or 0))),
            "endblock": "99999999",
            "sort": "asc",
            "page": str(page),
            "offset": str(ETHERSCAN_PAGE_SIZE),
            "apikey": api_key,
        })
        url = f"https://api.etherscan.io/v2/api?{params}"
        payload = fetch_json(url)
        if not isinstance(payload, dict):
            raise RuntimeError("Invalid Etherscan V2 response")
        status = str(payload.get("status") or "")
        message = str(payload.get("message") or "")
        result = payload.get("result")

        if status == "0":
            if "no transactions found" in message.lower() or (isinstance(result, str) and "no transactions found" in result.lower()):
                break
            raise RuntimeError(f"Etherscan V2 error: {message} / {result}")
        if not isinstance(result, list):
            raise RuntimeError(f"Unexpected Etherscan V2 result: {type(result).__name__}")
        if not result:
            break

        for row in result:
            if not isinstance(row, dict):
                continue
            try:
                block_num = int(row["blockNumber"])
                max_block = max(max_block, block_num)
                if str(row.get("to") or "").lower() != pay_lower:
                    continue
                if str(row.get("contractAddress") or "").lower() != usdt_lower:
                    continue
                ts = int(row["timeStamp"])
                amount_wei = int(row["value"])
                payments.append({
                    "from": str(row.get("from") or ""),
                    "to": str(row.get("to") or ""),
                    "contract": str(row.get("contractAddress") or ""),
                    "amount_wei": amount_wei,
                    "block_number": block_num,
                    "tx_hash": str(row.get("hash") or ""),
                    "paid_at": datetime.fromtimestamp(ts, tz=timezone.utc),
                })
            except (KeyError, TypeError, ValueError, OverflowError):
                continue

        if len(result) < ETHERSCAN_PAGE_SIZE:
            break
        time.sleep(0.25)

    return payments, max_block


def fetch_bsc_rpc_recent(start_block, rpc_call=_default_rpc_call):
    """Scan a bounded recent window on public BSC RPC nodes for USDT transfers."""
    latest_hex = rpc_call("eth_blockNumber", [])
    latest = int(latest_hex, 16)
    floor = max(0, latest - RPC_MAX_LOOKBACK)
    from_block = max(floor, max(0, int(start_block or 0)))

    pay_topic = _pad_topic(PAY_ADDRESS)
    block_ts = {}
    payments = []

    cursor = from_block
    while cursor <= latest:
        end = min(latest, cursor + RPC_CHUNK_BLOCKS - 1)
        logs = rpc_call("eth_getLogs", [{
            "address": USDT_BSC,
            "fromBlock": hex(cursor),
            "toBlock": hex(end),
            "topics": [TRANSFER_TOPIC, None, pay_topic],
        }])
        for log in logs or []:
            if not isinstance(log, dict):
                continue
            topics = log.get("topics") or []
            if len(topics) < 3 or str(topics[0]).lower() != TRANSFER_TOPIC:
                continue
            if str(topics[2]).lower() != pay_topic:
                continue
            sender = "0x" + str(topics[1])[-40:]
            tx_hash = str(log.get("transactionHash") or "")
            block_hex = str(log.get("blockNumber") or "")
            if not _ADDR_RE.match(sender) or not _TX_RE.match(tx_hash) or not block_hex:
                continue
            try:
                block_num = int(block_hex, 16)
                amount_wei = int(str(log.get("data") or "0x0"), 16)
            except ValueError:
                continue
            if block_hex not in block_ts:
                blk = rpc_call("eth_getBlockByNumber", [block_hex, False])
                if not isinstance(blk, dict) or not blk.get("timestamp"):
                    continue
                block_ts[block_hex] = datetime.fromtimestamp(int(blk["timestamp"], 16), tz=timezone.utc)
            payments.append({
                "from": sender,
                "to": PAY_ADDRESS,
                "contract": str(log.get("address") or USDT_BSC),
                "amount_wei": amount_wei,
                "block_number": block_num,
                "tx_hash": tx_hash,
                "paid_at": block_ts[block_hex],
            })
        cursor = end + 1

    return payments, latest


def load_previous(fetch_json=_default_fetch_json, out_path=OUT):
    """Load prior published subscribers.json from live URL, falling back to local file."""
    try:
        data = fetch_json(PREV_URL)
        if isinstance(data, dict) and isinstance(data.get("subscribers"), dict):
            return data
    except Exception:  # noqa: BLE001
        pass
    try:
        if out_path.is_file():
            data = json.loads(out_path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("subscribers"), dict):
                return data
    except Exception:  # noqa: BLE001
        pass
    return _normalize_previous(None)


def sync(
    previous,
    now,
    api_key=None,
    fetch_etherscan=fetch_etherscan_v2,
    fetch_rpc=fetch_bsc_rpc_recent,
):
    """Synchronize on-chain payments into the subscriber index with safe fallbacks."""
    if not verify_pay_address():
        raise RuntimeError("PAY_ADDRESS SHA-256 verification failed; aborting subscriber sync")

    prev = _normalize_previous(previous)
    if api_key:
        if prev["fullHistorySynced"] and prev["lastBlock"] > 0:
            start_block = max(0, prev["lastBlock"] - REORG_OVERLAP)
        else:
            start_block = 0
        try:
            payments, last_block = fetch_etherscan(api_key, start_block)
            return merge_payments(previous, payments, now, last_block, "etherscan-v2", True)
        except Exception as exc:  # noqa: BLE001
            print("subscribers etherscan-v2 failed, falling back to BSC RPC:", type(exc).__name__, exc)

    rpc_start = max(0, prev["lastBlock"] - REORG_OVERLAP)
    try:
        payments, last_block = fetch_rpc(rpc_start)
        return merge_payments(previous, payments, now, last_block, "bsc-rpc", prev["fullHistorySynced"])
    except Exception as exc:  # noqa: BLE001
        print("subscribers BSC RPC failed, preserving previous index:", type(exc).__name__, exc)
        return merge_payments(previous, [], now, prev["lastBlock"], "previous", prev["fullHistorySynced"])


def _write_atomic(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    fd, tmp_name = tempfile.mkstemp(prefix=".subscribers-", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(text)
        os.chmod(tmp_name, 0o644)
        os.replace(tmp_name, path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def main():
    api_key = (os.environ.get("BSCSCAN_API_KEY") or os.environ.get("ETHERSCAN_API_KEY") or "").strip() or None
    now = datetime.now(BJ)
    previous = load_previous()
    result = sync(previous, now, api_key=api_key)
    _write_atomic(OUT, result)
    print(
        f"subscribers: count={result['count']} stored={len(result['subscribers'])} "
        f"source={result['source']} full={result['fullHistorySynced']} lastBlock={result['lastBlock']}"
    )


if __name__ == "__main__":
    main()
