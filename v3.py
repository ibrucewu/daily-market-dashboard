import json
from datetime import date, timedelta
from pathlib import Path

from asia import META as ASIA_META
from commodities import META as COMMODITIES_META
from crypto import META as CRYPTO_META
from us import META as US_META

PERIODS = json.loads(Path('config/periods.json').read_text())['periods']
RULES = json.loads(Path('config/alert-rules.json').read_text())
FX = dict(DEXCHUS='USD/CNY', DEXJPUS='USD/JPY', DEXKOUS='USD/KRW', DEXSZUS='USD/CHF',
          DEXUSEU='EUR/USD', DEXUSUK='GBP/USD')
NAMES = dict(DCOILWTICO='WTI 原油', DCOILBRENTEU='布伦特原油', DFF='有效联邦基金利率',
             DFEDTARL='政策下限', DFEDTARU='政策上限')


def quote(key, row):
    kind = 'fx' if key in FX else 'oil' if key.startswith('DCOIL') else 'rates'
    name = FX.get(key) or NAMES.get(key) or key[3:].replace('MO','个月') + ('' if key.endswith('MO') else '年')+'美债'
    prior = row.get('previousClose')
    diff = row['value']-prior if prior is not None else None
    return dict(id=key, symbol=FX.get(key,key), name=name, assetType=kind, exchange=None,
                currency=name[-3:] if kind=='fx' else 'USD', price=row['value'],
                previousClose=prior, change=diff, changePercent=100*diff/prior if prior and prior>0 else None,
                returns=dict(zip(PERIODS,row['changes'])), baseDates=row.get('baseDates'),
                source='EIA / FRED' if kind=='oil' else 'Federal Reserve / FRED',
                sourceUrl='https://fred.stlouisfed.org/series/'+key, asOf=row['date'],
                fetchedAt=row['fetched'], timezone='America/New_York' if kind!='oil' else None,
                marketStatus='daily', dataStatus='stale' if row['status']=='fallback' else 'delayed',
                delaySeconds=None)


def asia_quote(key, row):
    _, name, _, _, symbol, currency, unit, exchange, tz_name, source_name, page_url = ASIA_META[key]
    prior = row.get('previousClose')
    diff = row['value'] - prior if prior is not None else None
    return dict(id=key, symbol=symbol, name=name, assetType='asia', exchange=exchange,
                currency=currency, unit=unit, price=row['value'],
                previousClose=prior, change=diff, changePercent=100 * diff / prior if prior and prior > 0 else None,
                returns=dict(zip(PERIODS, row['changes'])), baseDates=row.get('baseDates'),
                source=source_name, sourceUrl=page_url, asOf=row['date'],
                fetchedAt=row['fetched'], timezone=tz_name,
                marketStatus='daily', dataStatus='stale' if row['status'] == 'fallback' else 'delayed',
                delaySeconds=None)


def us_quote(key, row):
    _, name, symbol, currency, unit, exchange, source_name, page_url = US_META[key]
    prior = row.get('previousClose')
    diff = row['value'] - prior if prior is not None else None
    return dict(id=key, symbol=symbol, name=name, assetType='us', exchange=exchange,
                currency=currency, unit=unit, price=row['value'],
                previousClose=prior, change=diff, changePercent=100 * diff / prior if prior and prior > 0 else None,
                returns=dict(zip(PERIODS, row['changes'])), baseDates=row.get('baseDates'),
                source=source_name, sourceUrl=page_url, asOf=row['date'],
                fetchedAt=row['fetched'], timezone='America/New_York',
                marketStatus='daily', dataStatus='stale' if row['status'] == 'fallback' else 'delayed',
                delaySeconds=None)


def crypto_quote(key, row):
    _, name, _, symbol, page_url = CRYPTO_META[key]
    prior = row.get('previousClose')
    diff = row['value'] - prior if prior is not None else None
    return dict(id=key, symbol=symbol, name=name, assetType='crypto', exchange=row.get('sourceName') or 'Binance Public',
                currency='USDT', unit='USDT', price=row['value'], high=row.get('high'), low=row.get('low'),
                previousClose=prior, change=diff, changePercent=100 * diff / prior if prior and prior > 0 else None,
                returns=dict(zip(PERIODS, row['changes'])), baseDates=row.get('baseDates'),
                source=row.get('sourceName') or 'Binance Public', sourceUrl=page_url, asOf=row['date'],
                fetchedAt=row['fetched'], timezone='UTC',
                marketStatus='24/7', dataStatus='stale' if row['status'] == 'fallback' else 'delayed',
                delaySeconds=None)


def commodity_quote(key, row):
    _, name, _, _, symbol, currency, unit, exchange, tz_name, source_name, page_url = COMMODITIES_META[key]
    prior = row.get('previousClose')
    diff = row['value'] - prior if prior is not None else None
    return dict(id=key, symbol=symbol, name=name, assetType='commodities', exchange=exchange,
                currency=currency, unit=unit, price=row['value'],
                previousClose=prior, change=diff, changePercent=100 * diff / prior if prior and prior > 0 else None,
                returns=dict(zip(PERIODS, row['changes'])), baseDates=row.get('baseDates'),
                source=source_name, sourceUrl=page_url, asOf=row['date'],
                fetchedAt=row['fetched'], timezone=tz_name,
                marketStatus='daily', dataStatus='stale' if row['status'] == 'fallback' else 'delayed',
                delaySeconds=None)


def oil_signal(rows):
    rule = RULES['oil']
    pair = [rows.get(k) for k in rule['series']]
    if not all(r and r['status']=='ok' and r.get('history') for r in pair):
        return 'unverified', []
    series = [dict(r['history']) for r in pair]
    dates = sorted(set.union(*(set(s) for s in series)))[-rule['consecutiveTradingDays']:]
    evidence = []
    for day in dates:
        start = (date.fromisoformat(day)-timedelta(days=rule['lookbackDays']-1)).isoformat()
        values = {}
        for key, prices in zip(rule['series'],series):
            if day not in prices or min(prices)>start:
                return 'unverified', []
            high = max(v for t,v in prices.items() if start<=t<=day)
            if high<=0:
                return 'unverified', []
            values[key] = dict(price=prices[day], high=high, drawdown=(high-prices[day])*100/high)
        evidence.append(dict(date=day, values=values))
    if len(evidence)<rule['consecutiveTradingDays']:
        return 'unverified', []
    hit = all(v['drawdown']>=rule['drawdownPercent'] for e in evidence for v in e['values'].values())
    return ('triggered' if hit else 'monitoring'), evidence


def publish(data, previous):
    def write(path, obj):
        file = Path('site/api/v1',path,'index.json')
        file.parent.mkdir(parents=True,exist_ok=True)
        file.write_text(json.dumps(obj,ensure_ascii=False,allow_nan=False))

    rows = data['rows']
    status, evidence = oil_signal(rows)
    history = previous.get('alertHistory', [])
    if status=='monitoring' and history and history[-1]['status']=='triggered':
        status='reversed'
    if evidence and (not history or history[-1]['status']!=status):
        day = evidence[-1]['date']
        history.append(dict(id='oil-'+day+'-'+status,date=day,status=status,evidence=evidence))
    data['alertHistory']=history[-60:]
    data['alerts']=dict(oil=status,evidence=evidence,fed='unverified',centralBanks='unverified')
    quotes = {}
    for key,row in rows.items():
        if not row:
            continue
        quotes[key]=quote(key,row)
        write('assets/'+key,quotes[key])
        write('assets/'+key+'/history',row.get('history',[]))
    asia_rows = data.get('asia') or {}
    for key, row in asia_rows.items():
        if not row or key not in ASIA_META:
            continue
        quotes[key] = asia_quote(key, row)
        write('assets/' + key, quotes[key])
        write('assets/' + key + '/history', row.get('history', []))
    us_rows = data.get('us') or {}
    for key, row in us_rows.items():
        if not row or key not in US_META:
            continue
        quotes[key] = us_quote(key, row)
        write('assets/' + key, quotes[key])
        write('assets/' + key + '/history', row.get('history', []))
    crypto_data = data.get('crypto') or {}
    crypto_rows = crypto_data.get('rows') if isinstance(crypto_data, dict) else {}
    crypto_rows = crypto_rows or {}
    for key, row in crypto_rows.items():
        if not row or key not in CRYPTO_META:
            continue
        quotes[key] = crypto_quote(key, row)
        write('assets/' + key, quotes[key])
        write('assets/' + key + '/history', row.get('history', []))
    commodity_rows = data.get('commodities') or {}
    for key, row in commodity_rows.items():
        if not row or key not in COMMODITIES_META:
            continue
        if key in ('XAUUSD','XAGUSD') and len(row.get('history',[]))<2:
            archive=json.loads(Path(__file__).with_name('metals-50312326353.json').read_text())
            end=date.fromisoformat(row['date'])
            row['history']=[[d,v] for d,v in archive[key] if 0<(end-date.fromisoformat(d)).days<=420]
            row['history'].append([row['date'],row['value']])
        quotes[key] = commodity_quote(key, row)
        write('assets/' + key, quotes[key])
        write('assets/' + key + '/history', row.get('history', []))
    for key,row in data.get('crosses',{}).items():
        symbol=('USD' if key=='DEXCHUS' else key[:3])+'/CNY'
        q=quote(key,row)
        if row['source'].startswith('https://www.ecb.europa.eu/'):
            q.update(symbol=symbol,name=symbol,assetType='fx',currency='CNY',unit='元',
                     source='欧洲央行 · 同日参考汇率折算',sourceUrl=row['source'],timezone='Europe/Frankfurt')
        quotes[key]=q
        write('assets/'+key,q)
        write('assets/'+key+'/history',row['history'])
    data['quotes']=quotes
    for key in ('quotes','predictions','alerts','calendar'):
        write(key,data[key])
    write('asia', {k: quotes[k] for k in asia_rows if k in quotes})
    write('us', {k: quotes[k] for k in us_rows if k in quotes})
    write('crypto', dict(rows={k: quotes[k] for k in crypto_rows if k in quotes},
                         **{'global': crypto_data.get('global') if isinstance(crypto_data, dict) else None}))
    write('commodities', {k: quotes[k] for k in commodity_rows if k in quotes})
    write('macro', data.get('macro') or {})
    write('news', data.get('news') or [])
    write('sentiment', data.get('sentiment') or {})
    write('briefing', data.get('briefing'))
    write('health',dict(updated=data['updated'],count=len(quotes)))
    write('sources',{k:q['sourceUrl'] for k,q in quotes.items()})
    write('overview',[quotes[k] for k in ('DGS10','DEXCHUS','DCOILWTICO') if k in quotes])
    write('markets',{t:[q for q in quotes.values() if q['assetType']==t] for t in ('fx','rates','oil','commodities','asia','us','crypto')})
    write('liquidity',{k:q for k,q in quotes.items() if q['assetType']=='rates'})

