"""Keyless public daily spot series and global market metrics for crypto."""
import calendar
from bisect import bisect_right
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
import json
import math
from time import sleep

DAY = timedelta(days=1)

# (id, name, pair, symbol, page_url)
INSTRUMENTS = (
    ('BTC', 'BTC / USDT', 'BTCUSDT', 'BTC/USDT', 'https://www.binance.com/en/trade/BTC_USDT'),
    ('ETH', 'ETH / USDT', 'ETHUSDT', 'ETH/USDT', 'https://www.binance.com/en/trade/ETH_USDT'),
    ('SOL', 'SOL / USDT', 'SOLUSDT', 'SOL/USDT', 'https://www.binance.com/en/trade/SOL_USDT'),
    ('BNB', 'BNB / USDT', 'BNBUSDT', 'BNB/USDT', 'https://www.binance.com/en/trade/BNB_USDT'),
    ('DOGE', 'DOGE / USDT', 'DOGEUSDT', 'DOGE/USDT', 'https://www.binance.com/en/trade/DOGE_USDT'),
    ('XRP', 'XRP / USDT', 'XRPUSDT', 'XRP/USDT', 'https://www.binance.com/en/trade/XRP_USDT'),
)
META = {item[0]: item for item in INSTRUMENTS}
COINGECKO_GLOBAL = 'https://api.coingecko.com/api/v3/global'


def month_back(d, n):
    year, month = divmod(d.year * 12 + d.month - 1 - n, 12)
    return date(year, month + 1, min(d.day, calendar.monthrange(year, month + 1)[1]))


def valid_price(value):
    return type(value) in (int, float) and math.isfinite(value) and 0 < value < 1e9


def spot_endpoints(asset):
    return (
        ('binance', 'Binance Public',
         f'https://data-api.binance.vision/api/v3/klines?symbol={asset}USDT&interval=1d&limit=500'),
        ('gate', 'Gate.io',
         f'https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair={asset}_USDT&interval=1d&limit=500'),
    )


def parse_klines(provider, raw, utc_today):
    payload = json.loads(raw)
    if not isinstance(payload, list):
        raise ValueError('Invalid klines payload')
    points = {}
    for row in payload:
        if not isinstance(row, list):
            continue
        if provider == 'binance':
            if len(row) < 5:
                continue
            d = datetime.fromtimestamp(int(row[0]) / 1000, timezone.utc).date()
            price = float(row[4])
        elif provider == 'gate':
            if len(row) < 6:
                continue
            d = datetime.fromtimestamp(int(row[0]), timezone.utc).date()
            price = float(row[2])
        else:
            raise ValueError(f'Unknown provider: {provider}')
        if d > utc_today or not valid_price(price):
            continue
        points[d] = price
    if not points:
        raise ValueError('No valid crypto price points')
    return points


def build_row(points, now, utc_today, source_url, source_name):
    days = sorted(points)
    d = days[-1]
    if utc_today - d > 7 * DAY:
        raise ValueError('Stale crypto series')

    targets = [
        d - DAY,
        d - (d.weekday() + 1) * DAY,
        d - 7 * DAY,
        d - 14 * DAY,
        *(month_back(d, n) for n in (1, 3, 6, 12)),
        date(d.year, 1, 1) - DAY,
    ]
    dates = [days[i - 1] if (i := bisect_right(days, t)) else None for t in targets]
    bases = [points.get(t) for t in dates]
    current = points[d]

    def delta(base):
        if base is None or base <= 0:
            return None
        return round((current / base - 1) * 100, 2)

    return dict(
        history=[[t.isoformat(), round(points[t], 6)] for t in days if d - t <= 420 * DAY],
        baseDates=[t.isoformat() if t else None for t in dates],
        previousClose=round(bases[0], 6) if bases[0] is not None else None,
        source=source_url,
        sourceName=source_name,
        date=d.isoformat(),
        value=round(current, 6),
        fetched=now.isoformat(),
        changes=list(map(delta, bases)),
        status='ok',
    )


def validate_row(key, row, now):
    if not isinstance(row, dict) or key not in META:
        raise ValueError
    required = {'source', 'date', 'value', 'changes', 'fetched', 'status'}
    optional = {'history', 'baseDates', 'previousClose', 'sourceName', 'high', 'low'}
    if set(row) - optional != required:
        raise ValueError
    fetched = datetime.fromisoformat(row['fetched'])
    obs = date.fromisoformat(row['date'])
    utc_today = now.astimezone(timezone.utc).date()
    if not (date(2015, 1, 1) <= obs <= fetched.astimezone(timezone.utc).date()
            and utc_today - obs <= 7 * DAY
            and fetched <= now
            and isinstance(row['source'], str) and row['source'].startswith('https://')
            and row['status'] in ('ok', 'fallback')
            and valid_price(row['value'])
            and isinstance(row['changes'], list) and len(row['changes']) == 9
            and all(x is None or (type(x) in (int, float) and math.isfinite(x))
                    for x in row['changes'])):
        raise ValueError
    if "high" in row or "low" in row:
        if not (valid_price(row.get("high")) and valid_price(row.get("low")) and row["low"]<=row["value"]<=row["high"]):
            raise ValueError("Invalid daily range")
    return row


def day_range(provider, raw, day, close):
    for r in json.loads(raw):
        try:
            stamp=datetime.fromtimestamp(int(r[0])/(1000 if provider=="binance" else 1),timezone.utc).date()
            if stamp.isoformat()!=day:
                continue
            hi,lo=(float(r[2]),float(r[3])) if provider=="binance" else (float(r[3]),float(r[4]))
            if valid_price(hi) and valid_price(lo) and lo<=close<=hi:
                return dict(high=hi,low=lo)
        except (TypeError,ValueError,IndexError,OverflowError):
            continue
    return {}


def parse_global(raw, now):
    payload = json.loads(raw)
    node = payload.get('data')
    if not isinstance(node, dict):
        raise ValueError('Missing CoinGecko global data')
    mcap = float((node.get('total_market_cap') or {})['usd'])
    vol = float((node.get('total_volume') or {})['usd'])
    dom = node.get('market_cap_percentage') or {}
    btc_dom = float(dom['btc'])
    eth_dom = float(dom['eth'])
    chg_raw = node.get('market_cap_change_percentage_24h_usd')
    chg = round(float(chg_raw), 2) if chg_raw is not None and math.isfinite(float(chg_raw)) else None
    updated_at = node.get('updated_at')
    as_of = (datetime.fromtimestamp(int(updated_at), timezone.utc)
             if updated_at else now.astimezone(timezone.utc))
    if as_of > now + timedelta(minutes=10) or now - as_of > 7 * DAY:
        raise ValueError('Invalid global timestamp')
    item = dict(
        marketCapUsd=round(mcap, 2),
        volume24hUsd=round(vol, 2),
        btcDominance=round(btc_dom, 2),
        ethDominance=round(eth_dom, 2),
        marketCapChange24h=chg,
        asOf=as_of.isoformat(),
        fetched=now.isoformat(),
        source='CoinGecko',
        sourceUrl='https://www.coingecko.com/',
        status='ok',
    )
    return validate_global(item, now)


def validate_global(item, now):
    if not isinstance(item, dict):
        raise ValueError
    required = {
        'marketCapUsd', 'volume24hUsd', 'btcDominance', 'ethDominance',
        'marketCapChange24h', 'asOf', 'fetched', 'source', 'sourceUrl', 'status',
    }
    if set(item) != required:
        raise ValueError
    fetched = datetime.fromisoformat(item['fetched'])
    as_of = datetime.fromisoformat(item['asOf'])
    if not (fetched <= now
            and now - fetched <= 7 * DAY
            and now - as_of <= 7 * DAY
            and item['status'] in ('ok', 'fallback')
            and type(item['marketCapUsd']) in (int, float) and math.isfinite(item['marketCapUsd']) and item['marketCapUsd'] > 0
            and type(item['volume24hUsd']) in (int, float) and math.isfinite(item['volume24hUsd']) and item['volume24hUsd'] >= 0
            and type(item['btcDominance']) in (int, float) and 0 < item['btcDominance'] < 100
            and type(item['ethDominance']) in (int, float) and 0 < item['ethDominance'] < 100
            and (item['marketCapChange24h'] is None
                 or (type(item['marketCapChange24h']) in (int, float) and math.isfinite(item['marketCapChange24h'])))):
        raise ValueError
    return item


def load_crypto(download, now, previous):
    """Fetch USDT spot pairs (Binance Public / Gate.io fallback) and CoinGecko global stats."""
    previous = previous if isinstance(previous, dict) else {}
    prev_rows = previous.get('rows') if isinstance(previous.get('rows'), dict) else {}
    utc_today = now.astimezone(timezone.utc).date()
    rows = {}

    def update(item):
        key = item[0]
        try:
            old = validate_row(key, prev_rows[key], now)
        except (KeyError, ValueError, TypeError, OverflowError):
            old = None
        last_error = None
        for idx, (provider, source_name, url) in enumerate(spot_endpoints(key)):
            try:
                if idx > 0:
                    sleep(1)
                raw = download(url)
                points = parse_klines(provider, raw, utc_today)
                fresh = build_row(points, now, utc_today, url, source_name)
                fresh.update(day_range(provider,raw,fresh['date'],fresh['value']))
                validate_row(key, fresh, now)
                if old and fresh['date'] < old['date']:
                    raise ValueError('Date regression')
                rows[key] = fresh
                return
            except Exception as error:
                last_error = error
        rows[key] = dict(old, status='fallback') if old else None
        print('Crypto', key, type(last_error).__name__ if last_error else 'Error',
              'fallback' if old else 'missing')

    def load_global():
        try:
            old = validate_global(previous.get('global'), now)
        except (KeyError, ValueError, TypeError, OverflowError):
            old = None
        try:
            raw = download(COINGECKO_GLOBAL)
            return parse_global(raw, now)
        except Exception as error:
            print('Crypto global', type(error).__name__, 'fallback' if old else 'missing')
            return dict(old, status='fallback') if old else None

    with ThreadPoolExecutor(max_workers=4) as pool:
        global_future = pool.submit(load_global)
        list(pool.map(update, INSTRUMENTS))
        global_metrics = global_future.result()

    return dict(rows=rows, **{'global': global_metrics})

