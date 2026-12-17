"""Keyless public daily market series for China, Hong Kong, Japan, and Korea equities."""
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
    ('SHANGHAI', '上证指数', 'tencent', 'sh000001', '000001.SS', 'CNY', '点', 'SSE', 'Asia/Shanghai', '腾讯财经', 'https://gu.qq.com/sh000001'),
    ('SHENZHEN', '深证成指', 'tencent', 'sz399001', '399001.SZ', 'CNY', '点', 'SZSE', 'Asia/Shanghai', '腾讯财经', 'https://gu.qq.com/sz399001'),
    ('CHINEXT', '创业板指', 'tencent', 'sz399006', '399006.SZ', 'CNY', '点', 'SZSE', 'Asia/Shanghai', '腾讯财经', 'https://gu.qq.com/sz399006'),
    ('CSI300', '沪深300', 'tencent', 'sh000300', '000300.SS', 'CNY', '点', 'CSI', 'Asia/Shanghai', '腾讯财经', 'https://gu.qq.com/sh000300'),
    ('STAR50', '科创50', 'tencent', 'sh000688', '000688.SS', 'CNY', '点', 'SSE', 'Asia/Shanghai', '腾讯财经', 'https://gu.qq.com/sh000688'),
    ('HSI', '恒生指数', 'tencent', 'hkHSI', '^HSI', 'HKD', '点', 'HKEX', 'Asia/Hong_Kong', '腾讯财经', 'https://gu.qq.com/hkHSI'),
    ('NIKKEI', '日经225', 'yahoo', '^N225', '^N225', 'JPY', '点', 'TSE', 'Asia/Tokyo', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5EN225'),
    ('TOPIX', 'TOPIX ETF (1306.T)', 'yahoo', '1306.T', '1306.T', 'JPY', 'JPY', 'TSE', 'Asia/Tokyo', 'Yahoo Finance', 'https://finance.yahoo.com/quote/1306.T'),
    ('KOSPI', 'KOSPI', 'yahoo', '^KS11', '^KS11', 'KRW', '点', 'KRX', 'Asia/Seoul', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5EKS11'),
    ('KOSDAQ', 'KOSDAQ', 'yahoo', '^KQ11', '^KQ11', 'KRW', '点', 'KRX', 'Asia/Seoul', 'Yahoo Finance', 'https://finance.yahoo.com/quote/%5EKQ11'),
    ('CN_SEMI', '中证全指半导体', 'csindex', 'H30184', 'H30184', 'CNY', '点', 'CSI', 'Asia/Shanghai', '中证指数', 'https://www.csindex.com.cn/#/indices/family/detail?indexCode=H30184'),
    ('KR_SEMI', '韩国半导体 ETF (091160.KS)', 'yahoo', '091160.KS', '091160.KS', 'KRW', 'KRW', 'KRX', 'Asia/Seoul', 'Yahoo Finance', 'https://finance.yahoo.com/quote/091160.KS'),
)
META = {item[0]: item for item in INSTRUMENTS}


def month_back(d, n):
    year, month = divmod(d.year * 12 + d.month - 1 - n, 12)
    return date(year, month + 1, min(d.day, calendar.monthrange(year, month + 1)[1]))


def valid_price(value):
    return type(value) in (int, float) and math.isfinite(value) and 0 < value < 1e7


def endpoint(item, now):
    _, _, provider, code, *_ = item
    if provider == 'tencent':
        return f'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={code},day,,,500,qfq'
    if provider == 'yahoo':
        return f'https://query1.finance.yahoo.com/v8/finance/chart/{urlquote(code, safe="")}?range=2y&interval=1d'
    if provider == 'csindex':
        end = now.astimezone(ZoneInfo('Asia/Shanghai')).date()
        start = end - timedelta(days=500)
        return (f'https://www.csindex.com.cn/csindex-home/perf/index-perf'
                f'?indexCode={code}&startDate={start:%Y%m%d}&endDate={end:%Y%m%d}')
    raise ValueError(f'Unknown provider: {provider}')


def parse_points(item, raw, local_today):
    _, _, provider, code, _, _, _, _, tz_name, _, _ = item
    payload = json.loads(raw)
    points = {}

    if provider == 'tencent':
        node = (payload.get('data') or {}).get(code)
        if not isinstance(node, dict):
            raise ValueError('Missing Tencent node')
        rows = node.get('day') or node.get('qfqday')
        if not isinstance(rows, list):
            raise ValueError('Missing Tencent klines')
        for row in rows:
            if not isinstance(row, list) or len(row) < 3:
                continue
            d = date.fromisoformat(str(row[0])[:10])
            price = float(row[2])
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

    elif provider == 'csindex':
        rows = payload.get('data')
        if not isinstance(rows, list):
            raise ValueError('Missing CSIndex data')
        for row in rows:
            if not isinstance(row, dict) or not row.get('tradeDate') or row.get('close') is None:
                continue
            d = datetime.strptime(str(row['tradeDate']), '%Y%m%d').date()
            price = float(row['close'])
            if d > local_today or not valid_price(price):
                continue
            points[d] = price
    else:
        raise ValueError(f'Unknown provider: {provider}')

    if not points:
        raise ValueError('No valid price points')
    return points


def build_row(item, points, now, local_today, source_url):
    days = sorted(points)
    d = days[-1]
    if local_today - d > 21 * DAY:
        raise ValueError('Stale market series')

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
        previousClose=bases[0],
        source=source_url,
        date=d.isoformat(),
        value=round(current, 4),
        fetched=now.isoformat(),
        changes=list(map(delta, bases)),
        status='ok',
    )


def validate(key, row, now):
    if not isinstance(row, dict):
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


def load_asia(download, now, previous):
    """Fetch China/HK/Japan/Korea equity indices independently with per-item fallback."""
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
        url = endpoint(item, now)
        try:
            try:
                raw = download(url)
            except OSError:
                sleep(2)
                raw = download(url)
            points = parse_points(item, raw, local_today)
            fresh = build_row(item, points, now, local_today, url)
            validate(key, fresh, now)
            if old and fresh['date'] < old['date']:
                raise ValueError('Date regression')
            rows[key] = fresh
        except Exception as error:
            rows[key] = dict(old, status='fallback') if old else None
            print('Asia', key, type(error).__name__, 'fallback' if old else 'missing')

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(update, INSTRUMENTS))
    return rows
