"""Keyless public daily market series for major US equity indices and ETFs."""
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
NY = ZoneInfo('America/New_York')

# (id, name, symbol, currency, unit, exchange, source_name, page_url)
INSTRUMENTS = (
    ('SP500', '标普500', '^GSPC', 'USD', '点', 'S&P', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5EGSPC'),
    ('NASDAQ', '纳斯达克综合', '^IXIC', 'USD', '点', 'NASDAQ', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5EIXIC'),
    ('NASDAQ100', '纳斯达克100', '^NDX', 'USD', '点', 'NASDAQ', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5ENDX'),
    ('DOW', '道琼斯', '^DJI', 'USD', '点', 'DJI', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5EDJI'),
    ('RUSSELL', '罗素2000', '^RUT', 'USD', '点', 'FTSE Russell', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5ERUT'),
    ('SOX', '费城半导体', '^SOX', 'USD', '点', 'PHLX', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5ESOX'),
    ('VIX', 'VIX 波动率', '^VIX', 'USD', '点', 'CBOE', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5EVIX'),
    ('SPY', 'SPY', 'SPY', 'USD', 'USD', 'NYSE Arca', 'Yahoo Finance', 'https://finance.yahoo.com/quote/SPY'),
    ('QQQ', 'QQQ', 'QQQ', 'USD', 'USD', 'NASDAQ', 'Yahoo Finance', 'https://finance.yahoo.com/quote/QQQ'),
    ('SMH', 'SMH', 'SMH', 'USD', 'USD', 'NASDAQ', 'Yahoo Finance', 'https://finance.yahoo.com/quote/SMH'),
)
META = {item[0]: item for item in INSTRUMENTS}


def month_back(d, n):
    year, month = divmod(d.year * 12 + d.month - 1 - n, 12)
    return date(year, month + 1, min(d.day, calendar.monthrange(year, month + 1)[1]))


def valid_price(value):
    return type(value) in (int, float) and math.isfinite(value) and 0 < value < 1e7


def endpoints(symbol):
    encoded = urlquote(symbol, safe='')
    return (
        f'https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=2y&interval=1d',
        f'https://query2.finance.yahoo.com/v8/finance/chart/{encoded}?range=2y&interval=1d',
    )


def parse_yahoo(raw, local_today):
    payload = json.loads(raw)
    results = (payload.get('chart') or {}).get('result')
    if not isinstance(results, list) or not results:
        raise ValueError('Missing Yahoo result')
    result = results[0]
    timestamps = result.get('timestamp') or []
    closes = (((result.get('indicators') or {}).get('quote') or [{}])[0]).get('close') or []
    points = {}
    quote_time = None
    for ts, close in zip(timestamps, closes):
        if ts is None or close is None:
            continue
        d = datetime.fromtimestamp(int(ts), NY).date()
        price = float(close)
        if d > local_today or not valid_price(price):
            continue
        points[d] = price
    meta = result.get('meta') or {}
    rt_price_raw = meta.get('regularMarketPrice')
    rt_ts = meta.get('regularMarketTime')
    if rt_price_raw is not None and rt_ts is not None:
        try:
            rt_price = float(rt_price_raw)
            rt_dt = datetime.fromtimestamp(int(rt_ts), NY)
            if rt_dt.date() <= local_today and valid_price(rt_price):
                if not points or rt_dt.date() >= max(points):
                    points[rt_dt.date()] = rt_price
                    quote_time = rt_dt.strftime('%Y-%m-%d %H:%M')
        except (TypeError, ValueError, OverflowError):
            pass
    if not points:
        raise ValueError('No valid price points')
    return points, quote_time


def build_row(points, now, local_today, source_url, quote_time=None):
    days = sorted(points)
    d = days[-1]
    if local_today - d > 21 * DAY:
        raise ValueError('Stale US market series')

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

    row = dict(
        history=[[t.isoformat(), round(points[t], 4)] for t in days if d - t <= 420 * DAY],
        baseDates=[t.isoformat() if t else None for t in dates],
        previousClose=bases[0],
        source=source_url,
        date=d.isoformat(),
        value=round(current, 4),
        fetched=now.isoformat(),
        changes=list(map(delta, bases)),
        status='ok',
    )
    if quote_time:
        row['quoteTime'] = quote_time
    return row


def validate(key, row, now):
    if not isinstance(row, dict) or key not in META:
        raise ValueError
    required = {'source', 'date', 'value', 'changes', 'fetched', 'status'}
    optional = {'history', 'baseDates', 'previousClose', 'quoteTime'}
    if set(row) - optional != required:
        raise ValueError
    fetched = datetime.fromisoformat(row['fetched'])
    obs = date.fromisoformat(row['date'])
    local_today = now.astimezone(NY).date()
    if not (date(1990, 1, 1) <= obs <= fetched.astimezone(NY).date()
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


def load_us(download, now, previous):
    """Fetch major US equity indices and ETFs independently with per-item fallback."""
    previous = previous if isinstance(previous, dict) else {}
    local_today = now.astimezone(NY).date()
    rows = {}

    def update(item):
        key, _, symbol, *_ = item
        try:
            old = validate(key, previous[key], now)
        except (KeyError, ValueError, TypeError, OverflowError):
            old = None
        last_error = None
        for idx, url in enumerate(endpoints(symbol)):
            try:
                if idx > 0:
                    sleep(1)
                raw = download(url)
                points, quote_time = parse_yahoo(raw, local_today)
                fresh = build_row(points, now, local_today, url, quote_time=quote_time)
                validate(key, fresh, now)
                if old and fresh['date'] < old['date']:
                    raise ValueError('Date regression')
                rows[key] = fresh
                return
            except Exception as error:
                last_error = error
        rows[key] = dict(old, status='fallback') if old else None
        print('US', key, type(last_error).__name__ if last_error else 'Error',
              'fallback' if old else 'missing')

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(update, INSTRUMENTS))
    return rows
