"""Keyless public market series for China, Hong Kong, Japan, and Korea equities (with intraday sync)."""
import calendar
from bisect import bisect_right
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
import json
import math
import re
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
    ('CN_SEMI', '中证全指半导体', 'csindex', 'H30184', 'H30184', 'CNY', '点', 'CSI', 'Asia/Shanghai', '中证指数 / 东方财富', 'https://www.csindex.com.cn/#/indices/family/detail?indexCode=H30184'),
    ('KR_SEMI', '韩国半导体 ETF (091160.KS)', 'yahoo', '091160.KS', '091160.KS', 'KRW', 'KRW', 'KRX', 'Asia/Seoul', 'Yahoo Finance', 'https://finance.yahoo.com/quote/091160.KS'),
)
META = {item[0]: item for item in INSTRUMENTS}

# Eastmoney secids used for intraday sync (CN_SEMI) and fallback (China/HK)
EASTMONEY_SECIDS = {
    'SHANGHAI': '1.000001',
    'SHENZHEN': '0.399001',
    'CHINEXT': '0.399006',
    'CSI300': '1.000300',
    'STAR50': '1.000688',
    'HSI': '100.HSI',
    'CN_SEMI': '2.H30184',
}


def month_back(d, n):
    year, month = divmod(d.year * 12 + d.month - 1 - n, 12)
    return date(year, month + 1, min(d.day, calendar.monthrange(year, month + 1)[1]))


def valid_price(value):
    return type(value) in (int, float) and math.isfinite(value) and 0 < value < 1e7


def eastmoney_kline_url(secid):
    return (f'https://push2his.eastmoney.com/api/qt/stock/kline/get'
            f'?secid={secid}&fields1=f1,f2,f3&fields2=f51,f52,f53&klt=101&fqt=1&end=20500101&lmt=500')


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


def candidate_sources(item, now):
    key, _, provider, code, *_ = item
    primary = endpoint(item, now)
    if provider == 'tencent':
        sources = [('tencent', primary)]
        if key in EASTMONEY_SECIDS:
            sources.append(('eastmoney', eastmoney_kline_url(EASTMONEY_SECIDS[key])))
        return sources
    if provider == 'yahoo':
        encoded = urlquote(code, safe='')
        return [
            ('yahoo', primary),
            ('yahoo', f'https://query2.finance.yahoo.com/v8/finance/chart/{encoded}?range=2y&interval=1d'),
        ]
    if provider == 'csindex':
        sources = []
        if key in EASTMONEY_SECIDS:
            # Eastmoney provides intraday updates for H30184; CSIndex is official end-of-day fallback.
            sources.append(('eastmoney', eastmoney_kline_url(EASTMONEY_SECIDS[key])))
        sources.append(('csindex', primary))
        return sources
    raise ValueError(f'Unknown provider: {provider}')


def parse_tencent_qt_time(raw_stamp):
    digits = re.sub(r'\D', '', str(raw_stamp or ''))
    if len(digits) >= 12:
        try:
            dt = datetime.strptime(digits[:12], '%Y%m%d%H%M')
            return dt.date(), dt.strftime('%Y-%m-%d %H:%M')
        except ValueError:
            return None, None
    return None, None


def parse_points_with_meta(provider, code, tz_name, raw, local_today):
    payload = json.loads(raw)
    points = {}
    quote_time = None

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
        # Merge real-time intraday quote from Tencent qt block when available.
        qt = (node.get('qt') or {}).get(code)
        if isinstance(qt, list) and len(qt) > 30:
            try:
                rt_price = float(qt[3])
                rt_date, rt_label = parse_tencent_qt_time(qt[30])
                if rt_date and rt_date <= local_today and valid_price(rt_price):
                    if not points or rt_date >= max(points):
                        points[rt_date] = rt_price
                        quote_time = rt_label
            except (TypeError, ValueError):
                pass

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
        # Merge intraday regularMarketPrice from Yahoo meta so active sessions never lag behind.
        meta = result.get('meta') or {}
        rt_price_raw = meta.get('regularMarketPrice')
        rt_ts = meta.get('regularMarketTime')
        if rt_price_raw is not None and rt_ts is not None:
            try:
                rt_price = float(rt_price_raw)
                rt_dt = datetime.fromtimestamp(int(rt_ts), tz)
                if rt_dt.date() <= local_today and valid_price(rt_price):
                    if not points or rt_dt.date() >= max(points):
                        points[rt_dt.date()] = rt_price
                        quote_time = rt_dt.strftime('%Y-%m-%d %H:%M')
            except (TypeError, ValueError, OverflowError):
                pass

    elif provider == 'eastmoney':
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
    return points, quote_time


def parse_points(item, raw, local_today):
    _, _, provider, code, _, _, _, _, tz_name, _, _ = item
    points, _ = parse_points_with_meta(provider, code, tz_name, raw, local_today)
    return points


def build_row(item, points, now, local_today, source_url, quote_time=None):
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
    if not isinstance(row, dict):
        raise ValueError
    required = {'source', 'date', 'value', 'changes', 'fetched', 'status'}
    optional = {'history', 'baseDates', 'previousClose', 'quoteTime'}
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
    """Fetch China/HK/Japan/Korea equity indices independently with intraday merge and failover."""
    previous = previous if isinstance(previous, dict) else {}
    rows = {}

    def update(item):
        key, _, _, code, _, _, _, _, tz_name, _, _ = item
        tz = ZoneInfo(tz_name)
        local_today = now.astimezone(tz).date()
        try:
            old = validate(key, previous[key], now)
        except (KeyError, ValueError, TypeError, OverflowError):
            old = None
        last_error = None
        for idx, (provider, url) in enumerate(candidate_sources(item, now)):
            try:
                if idx > 0:
                    sleep(1)
                try:
                    raw = download(url)
                except OSError:
                    sleep(1)
                    raw = download(url)
                points, quote_time = parse_points_with_meta(provider, code, tz_name, raw, local_today)
                fresh = build_row(item, points, now, local_today, url, quote_time=quote_time)
                validate(key, fresh, now)
                if old and fresh['date'] < old['date']:
                    raise ValueError('Date regression')
                rows[key] = fresh
                return
            except Exception as error:
                last_error = error
        rows[key] = dict(old, status='fallback') if old else None
        print('Asia', key, type(last_error).__name__ if last_error else 'Error',
              'fallback' if old else 'missing')

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(update, INSTRUMENTS))
    return rows
