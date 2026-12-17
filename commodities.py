"""Keyless public daily market series for precious metals and commodity futures."""
import calendar
from bisect import bisect_right
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
import json
import math
from time import sleep
from urllib.parse import quote as urlquote
from zoneinfo import ZoneInfo

DAY = timedelta(days=1)

# (id, name, provider, code, symbol, currency, unit, exchange, timezone, source_name, page_url)
INSTRUMENTS = (
    ('XAUUSD', '黄金现货 (XAU/USD)', 'eastmoney', '122.XAU', 'XAU/USD', 'USD', '美元/盎司', 'OTC', 'UTC', '东方财富', 'https://quote.eastmoney.com/globalfuture/XAU.html'),
    ('XAGUSD', '白银现货 (XAG/USD)', 'eastmoney', '122.XAG', 'XAG/USD', 'USD', '美元/盎司', 'OTC', 'UTC', '东方财富', 'https://quote.eastmoney.com/globalfuture/XAG.html'),
    ('GOLD_FUT', '黄金期货 (GC=F)', 'yahoo', 'GC=F', 'GC=F', 'USD', '美元/盎司', 'COMEX', 'America/New_York', 'Yahoo Finance', 'https://finance.yahoo.com/quote/GC%3DF'),
    ('SILVER_FUT', '白银期货 (SI=F)', 'yahoo', 'SI=F', 'SI=F', 'USD', '美元/盎司', 'COMEX', 'America/New_York', 'Yahoo Finance', 'https://finance.yahoo.com/quote/SI%3DF'),
    ('BRENT_FUT', '布伦特原油期货 (BZ=F)', 'yahoo', 'BZ=F', 'BZ=F', 'USD', '美元/桶', 'ICE', 'America/New_York', 'Yahoo Finance', 'https://finance.yahoo.com/quote/BZ%3DF'),
    ('WTI_FUT', 'WTI 原油期货 (CL=F)', 'yahoo', 'CL=F', 'CL=F', 'USD', '美元/桶', 'NYMEX', 'America/New_York', 'Yahoo Finance', 'https://finance.yahoo.com/quote/CL%3DF'),
)
META = {item[0]: item for item in INSTRUMENTS}


def month_back(d, n):
    year, month = divmod(d.year * 12 + d.month - 1 - n, 12)
    return date(year, month + 1, min(d.day, calendar.monthrange(year, month + 1)[1]))


def valid_price(value):
    return type(value) in (int, float) and math.isfinite(value) and 0 < value < 1e7


def endpoints(item):
    _, _, provider, code, *_ = item
    if provider == 'eastmoney':
        return (
            f'https://push2his.eastmoney.com/api/qt/stock/kline/get'
            f'?secid={code}&fields1=f1,f2,f3&fields2=f51,f52,f53&klt=101&fqt=1&end=20500101&lmt=500',
        )
    if provider == 'yahoo':
        encoded = urlquote(code, safe='')
        return (
            f'https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=2y&interval=1d',
            f'https://query2.finance.yahoo.com/v8/finance/chart/{encoded}?range=2y&interval=1d',
        )
    raise ValueError(f'Unknown provider: {provider}')


def parse_points(item, raw, local_today):
    _, _, provider, _, _, _, _, _, tz_name, _, _ = item
    payload = json.loads(raw)
    points = {}

    if provider == 'eastmoney':
        klines = (payload.get('data') or {}).get('klines')
        if not isinstance(klines, list):
            raise ValueError('Missing Eastmoney klines')
        for entry in klines:
            if not isinstance(entry, str):
                continue
            parts = entry.split(',')
            if len(parts) < 3:
                continue
            d = date.fromisoformat(parts[0][:10])
            price = float(parts[2])
            if d > local_today or not valid_price(price):
                continue
            points[d] = price

    elif provider == 'yahoo':
        results = (payload.get('chart') or {}).get('result')
        if not isinstance(results, list) or not results:
            raise ValueError('Missing Yahoo result')
        result = results[0]
        timestamps = result.get('timestamp') or []
        closes = (((result.get('indicators') or {}).get('quote') or [{}])[0]).get('close') or []
        tz = ZoneInfo(tz_name)
        for ts, close in zip(timestamps, closes):
            if ts is None or close is None:
                continue
            d = datetime.fromtimestamp(int(ts), tz).date()
            price = float(close)
            if d > local_today or not valid_price(price):
                continue
            points[d] = price

    else:
        raise ValueError(f'Unknown provider: {provider}')

    if not points:
        raise ValueError('No valid commodity price points')
    return points


def build_row(points, now, local_today, source_url):
    days = sorted(points)
    d = days[-1]
    if local_today - d > 21 * DAY:
        raise ValueError('Stale commodity series')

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
        history=[[t.isoformat(), round(points[t], 4)] for t in days if d - t <= 420 * DAY],
        baseDates=[t.isoformat() if t else None for t in dates],
        previousClose=round(bases[0], 4) if bases[0] is not None else None,
        source=source_url,
        date=d.isoformat(),
        value=round(current, 4),
        fetched=now.isoformat(),
        changes=list(map(delta, bases)),
        status='ok',
    )


def validate(key, row, now):
    if not isinstance(row, dict) or key not in META:
        raise ValueError
    required = {'source', 'date', 'value', 'changes', 'fetched', 'status'}
    optional = {'history', 'baseDates', 'previousClose'}
    if set(row) - optional != required:
        raise ValueError
    item = META[key]
    tz = ZoneInfo(item[8])
    fetched = datetime.fromisoformat(row['fetched'])
    obs = date.fromisoformat(row['date'])
    local_today = now.astimezone(tz).date()
    if not (date(1990, 1, 1) <= obs <= fetched.astimezone(tz).date()
            and local_today - obs <= 21 * DAY
            and fetched <= now
            and isinstance(row['source'], str) and row['source'].startswith('https://')
            and row['status'] in ('ok', 'fallback')
            and valid_price(row['value'])
            and isinstance(row['changes'], list) and len(row['changes']) == 9
            and all(x is None or (type(x) in (int, float) and math.isfinite(x))
                    for x in row['changes'])):
        raise ValueError
    return row


def load_commodities(download, now, previous):
    """Fetch precious metals spot/futures and oil futures independently with fallback."""
    previous = previous if isinstance(previous, dict) else {}
    rows = {}

    def update(item):
        key = item[0]
        tz = ZoneInfo(item[8])
        local_today = now.astimezone(tz).date()
        try:
            old = validate(key, previous[key], now)
        except (KeyError, ValueError, TypeError, OverflowError):
            old = None
        last_error = None
        for idx, url in enumerate(endpoints(item)):
            try:
                if idx > 0:
                    sleep(1)
                raw = download(url)
                points = parse_points(item, raw, local_today)
                fresh = build_row(points, now, local_today, url)
                validate(key, fresh, now)
                if old and fresh['date'] < old['date']:
                    raise ValueError('Date regression')
                rows[key] = fresh
                return
            except Exception as error:
                last_error = error
        rows[key] = dict(old, status='fallback') if old else None
        print('Commodities', key, type(last_error).__name__ if last_error else 'Error',
              'fallback' if old else 'missing')

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(update, INSTRUMENTS))
    return rows
