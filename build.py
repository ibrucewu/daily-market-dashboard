import calendar
from bisect import bisect_right
import v3
from concurrent.futures import ThreadPoolExecutor
from time import sleep
import csv
import json
import math
import os
from datetime import date, datetime, timedelta
from urllib.request import Request, urlopen
from pathlib import Path
from zoneinfo import ZoneInfo

from ai_briefing import load_briefing
from asia import load_asia
from bls import load_calendar
from commodities import load_commodities
from crypto import load_crypto
from macro import load_macro
from news import load_news
from polymarket import load_predictions
from sentiment import load_sentiment, load_crypto_sentiment
from us import load_us

FX = ('DEXCHUS', 'DEXUSEU', 'DEXJPUS', 'DEXUSUK', 'DEXSZUS', 'DEXKOUS')
RATES = ('DGS1MO', 'DGS3MO', 'DGS6MO', 'DGS1', 'DGS2', 'DGS5', 'DGS10', 'DGS30',
         'DFEDTARL', 'DFEDTARU', 'DFF')
IDS = ('DEXCHUS', 'DGS10', 'DCOILWTICO', *FX[1:], 'DCOILBRENTEU', *(k for k in RATES if k != 'DGS10'))
BASE = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id='
PREVIOUS = os.environ.get('PREVIOUS_SNAPSHOT_URL') or 'https://ibrucewu.github.io/daily-market-dashboard/snapshot.json'
BJ = ZoneInfo('Asia/Shanghai')
DAY = timedelta(days=1)


BROWSER_UA_HOSTS = (
    'yahoo.com', 'eastmoney.com', 'binance.vision', 'coingecko.com', 'gateio.ws',
    'federalreserve.gov', 'cnbc.com', 'awtmt.com', 'sina.com.cn', 'chinabond.com.cn',
)


def download(url):
    needs_ua = any(host in url for host in BROWSER_UA_HOSTS)
    target = Request(url, headers={'User-Agent': 'Mozilla/5.0'}) if needs_ua else url
    with urlopen(target, timeout=30) as response:
        return response.read().decode('utf-8-sig')


def month_back(d, n):
    year, month = divmod(d.year * 12 + d.month - 1 - n, 12)
    return date(year, month + 1, min(d.day, calendar.monthrange(year, month+1)[1]))


def valid_value(key, value):
    if key in RATES:
        low, high = -20, 100
    elif key in FX:
        low, high = 0, 10000 if key in ('DEXJPUS','DEXKOUS') else 100
    else:
        low, high = -500, 5000
    return type(value) in (float, int) and low < value < high


def parse(key, raw, now):
    rows = csv.reader(raw.splitlines())
    if next(rows) != ['observation_date', key]:
        raise ValueError
    points = {}
    for stamp, value in rows:
        d = date.fromisoformat(stamp)
        if value in ('', '.'):
            continue
        number = float(value)
        if d > now.date() or d in points or not valid_value(key, number):
            raise ValueError
        points[d] = number
    days = sorted(points)
    d = days[-1]
    if now.date() - d > 21 * DAY:
        raise ValueError
    targets = [d-DAY, d-(d.weekday()+1)*DAY, d-7*DAY, d-14*DAY,
               *(month_back(d,n) for n in (1,3,6,12)), date(d.year,1,1)-DAY]
    dates = [days[i-1] if (i := bisect_right(days,t)) else None for t in targets]
    bases = [points.get(t) for t in dates]
    current = points[d]

    def delta(base):
        if base is None:
            return None
        if key in RATES:
            return round((current-base)*100, 2)
        if base <= 0:
            return None
        return round((current/base-1)*100, 2)

    return dict(history=[[t.isoformat(), points[t]] for t in days if d-t <= 420*DAY],
                baseDates=[t.isoformat() if t else None for t in dates],
                previousClose=bases[0], source=BASE+key, date=d.isoformat(), value=current,
                fetched=now.isoformat(), changes=list(map(delta, bases)))


def validate(key, row, now):
    if not isinstance(row,dict) or set(row) - {'history','baseDates','previousClose'} != {'source','date','value','changes','fetched','status'}:
        raise ValueError
    fetched = datetime.fromisoformat(row['fetched'])
    if not (date(1950,1,1) <= date.fromisoformat(row['date']) <= fetched.astimezone(BJ).date()
            and fetched <= now and row['source'] == BASE+key
            and row['status'] in ('ok','fallback') and valid_value(key,row['value'])
            and isinstance(row['changes'], list) and len(row['changes']) == 9
            and all(x is None or type(x) in (int,float) and math.isfinite(x)
                    for x in row['changes'])):
        raise ValueError
    return row


# Verified FRED histories from the last complete Pages release before the outage.
ARCHIVE = json.loads(Path(__file__).with_name('fred-50312326353.json').read_text())


def cached_history(key, row):
    end = date.fromisoformat(row['date'])
    points = {}
    history = row.get('history')
    if not isinstance(history, list) or len(history) < 2:
        history = ARCHIVE.get(key, [])
    for entry in history:
        if not isinstance(entry, list) or len(entry) != 2:
            continue
        stamp, value = entry
        try:
            day = date.fromisoformat(stamp)
        except (TypeError, ValueError):
            continue
        if end - 420*DAY <= day < end and valid_value(key, value):
            points[day.isoformat()] = value
    points[row['date']] = row['value']
    return [[stamp, points[stamp]] for stamp in sorted(points)]


def snapshot(previous, fetch, now):
    rows = {}
    def update(key):
        try:
            old = validate(key, previous[key], now)
        except (KeyError, ValueError, TypeError, OverflowError):
            old = None
        try:
            try:
                raw = fetch(BASE+key)
            except OSError:
                sleep(3)
                raw = fetch(BASE+key)
            fresh = dict(parse(key, raw, now), status='ok')
            validate(key, fresh, now)
            if old and fresh['date'] < old['date']:
                raise ValueError
            rows[key] = fresh
        except Exception as error:
            rows[key] = dict(old, status='fallback', history=cached_history(key,old)) if old else None
            print(key, type(error).__name__, 'fallback' if old else 'missing')
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(update, IDS))
    if not any(row and row['status']=='ok' for row in rows.values()):
        raise RuntimeError('No fresh sources. Deployment stopped.')
    return dict(updated=now.isoformat(), rows=rows)


def build_dashboard(previous, fetch, now):
    """Keep daily series as publication gate. Optional feeds fail independently."""
    if not isinstance(previous, dict):
        previous = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        calendar = pool.submit(load_calendar, fetch, now)
        predictions = pool.submit(load_predictions, fetch, now, previous.get('predictions'))
        asia = pool.submit(load_asia, fetch, now, previous.get('asia'))
        us = pool.submit(load_us, fetch, now, previous.get('us'))
        crypto = pool.submit(load_crypto, fetch, now, previous.get('crypto'))
        crypto_index = pool.submit(load_crypto_sentiment, fetch, now)
        macro = pool.submit(load_macro, fetch, now, previous.get('macro'))
        commodities = pool.submit(load_commodities, fetch, now, previous.get('commodities'))
        news = pool.submit(load_news, fetch, now, previous.get('news'))
        data = snapshot(previous.get('rows', {}), fetch, now)
        data['calendar'] = calendar.result()
        data['predictions'] = predictions.result()
        data['asia'] = asia.result()
        data['us'] = us.result()
        data['crypto'] = crypto.result()
        data['macro'] = macro.result()
        data['commodities'] = commodities.result()
        data['news'] = news.result()
    data['sentiment'] = load_sentiment(data['asia'], now, previous.get('sentiment'))
    if crypto_index.result():
        data["sentiment"]["crypto"] = crypto_index.result()
    data['briefing'] = load_briefing(data, now, previous.get('briefing'))
    print('Calendar:', len(data['calendar']))
    print('Polymarket active contracts:', len(data['predictions']))
    print('Asia indices:', sum(1 for row in data['asia'].values() if row))
    print('US equities:', sum(1 for row in data['us'].values() if row))
    print('Crypto pairs:', sum(1 for row in (data['crypto'].get('rows') or {}).values() if row),
          'global:', bool(data['crypto'].get('global')))
    print('Macro indicators:', sum(1 for row in data['macro'].values() if row))
    print('Commodities:', sum(1 for row in data['commodities'].values() if row))
    print('Breaking news:', len(data['news']))
    sent = data['sentiment']
    print('Sentiment:',
          'US=' + (f"{sent['us']['score']}({sent['us']['ratingLabel']})" if sent.get('us') else 'missing'),
          'CN=' + (f"{sent['cn']['score']}({sent['cn']['ratingLabel']})" if sent.get('cn') else 'missing'))
    briefing = data['briefing']
    print('AI briefing:', f"{briefing['status']} ({briefing['provider']}/{briefing['model']})" if briefing else 'disabled')
    return data


if __name__ == '__main__':
    from og_image import write_og_image
    write_og_image()
    from atlas_icons import write_icons
    write_icons()
    import currency
    try:
        previous = json.loads(download(PREVIOUS))
    except (OSError, ValueError):
        previous = {}
        print('No readable previous snapshot')
    now = datetime.now(BJ)
    with ThreadPoolExecutor(max_workers=1) as pool:
        feeds = pool.submit(currency.collect, download, now)
        data = build_dashboard(previous, download, now)
        currency.apply(data, previous, feeds.result(), now, parse)
    try:
        url = 'https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPTA_WEB_TREASURYYIELD&columns=SOLAR_DATE,EMM00166462&sortColumns=SOLAR_DATE&sortTypes=-1&pageSize=1000'
        rows = json.loads(download(url))['result']['data']
        points = {str(row['SOLAR_DATE'])[:10]: float(row['EMM00166462']) for row in rows if row.get('EMM00166462') is not None}
        data['cnTreasury'] = sorted((d, v) for d, v in points.items() if date.fromisoformat(d) <= now.date() and -5 < v < 25) or previous.get('cnTreasury', [])
    except (ValueError, OSError, KeyError, TypeError):
        data['cnTreasury'] = previous.get('cnTreasury', [])
    from translations import localize
    localize(data, previous)
    v3.publish(data, previous)
    from daily_brief import run as publish_daily_brief
    from china_bonds import load as load_china_bonds
    from brief_quotes import load as load_brief_quotes
    publish_daily_brief(data, previous, now, bond_loader=lambda t: load_china_bonds(download, t),
                        quote_loader=lambda t: load_brief_quotes(download,t),
                        approved_report=json.loads(Path("config/daily-brief-approved.json").read_text()))
    try:
        import bsc_brief
        bsc_brief.main([])
    except Exception as exc:  # BSC brief must never break the main build
        print('BSC brief snapshot skipped:', exc)
    try:
        import bsc_lists
        bsc_lists.main()
    except Exception as exc:  # BSC list snapshot must never break the main build
        print('BSC lists snapshot skipped:', exc)
    try:
        import subscribers
        subscribers.main()
    except Exception as exc:  # Subscriber index must never break the main build
        print('Subscribers index skipped:', exc)
    Path('site/snapshot.json').write_text(json.dumps(data, allow_nan=False))

