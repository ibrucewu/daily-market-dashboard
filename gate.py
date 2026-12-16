"""Gate API v4 public spot data. All prices are in USDT, not USD."""
import json
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

BASE = 'https://api.gateio.ws/api/v4/spot/'
ASSETS = ('BTC', 'ETH', 'SOL')
MAX_AGE = timedelta(hours=2)


def number(value, price=False):
    if type(value) not in (int, float, str):
        raise ValueError('invalid number')
    n = float(value)
    if not math.isfinite(n) or not ((0 < n < 1e9) if price else (-100 <= n < 1e5)):
        raise ValueError('invalid quote')
    return n


def changes(candles, value, today):
    """Gate spot candles use epoch seconds at [0] and the open price at [5]."""
    opens = {}
    if isinstance(candles, list):
        for candle in candles:
            if not isinstance(candle, list) or len(candle) < 6:
                continue
            try:
                stamp = int(candle[0])
                if stamp % 86400 == 0:
                    opens[stamp] = number(candle[5], price=True)
            except (ValueError, TypeError, OverflowError):
                continue

    def relative(day):
        base = opens.get(int(day.timestamp()))
        if base:
            try:
                return round(number((value / base - 1) * 100), 2)
            except ValueError:
                pass
        return None

    return relative(today), relative(today - timedelta(days=today.weekday()))


def fallback(row, now):
    try:
        fetched = datetime.fromisoformat(row['fetched'])
        if not timedelta(0) <= now - fetched <= MAX_AGE or row['status'] not in ('ok', 'fallback'):
            return None
        result = dict(status='fallback', value=number(row['value'], price=True), fetched=fetched.isoformat())
        for field in ('day', 'rolling', 'week'):
            result[field] = None if row[field] is None else number(row[field])
        if fetched.astimezone(timezone.utc).date() != now.astimezone(timezone.utc).date():
            result['day'] = result['week'] = None
        return result
    except (KeyError, ValueError, TypeError, OverflowError):
        return None


def load_crypto(download, now, previous):
    today = now.astimezone(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    def load(asset):
        pair = asset + '_USDT'
        try:
            ticker, = json.loads(download(BASE + 'tickers?currency_pair=' + pair))
            if ticker['currency_pair'] != pair:
                raise ValueError('wrong pair')
            value = number(ticker['last'], price=True)
        except Exception as error:
            print(asset, 'ticker', type(error).__name__)
            return fallback(previous.get(asset), now) if isinstance(previous, dict) else None

        try:
            rolling = round(number(ticker.get('change_percentage')), 2)
        except (ValueError, TypeError, OverflowError):
            rolling = None

        try:
            raw = download(BASE + 'candlesticks?currency_pair=' + pair + '&interval=1d&limit=7')
            day, week = changes(json.loads(raw), value, today)
        except Exception as error:
            print(asset, 'candles', type(error).__name__)
            day = week = None
        return dict(value=value, day=day, rolling=rolling, week=week, fetched=now.isoformat(), status='ok')

    with ThreadPoolExecutor(max_workers=3) as pool:
        return {k: v for k, v in zip(ASSETS, pool.map(load, ASSETS)) if v is not None}
