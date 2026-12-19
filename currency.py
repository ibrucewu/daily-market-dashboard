"""Annual monetary aggregates and daily RMB cross rates."""
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
from zipfile import BadZipFile

WB = 'https://api.worldbank.org/v2/country/all/indicator/{}?format=json&date={start}:{end}&per_page=2000'
ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml'
M3 = 'https://data-api.ecb.europa.eu/service/data/BSI/M.U2.Y.V.M30.X.1.U2.2300.Z01.E?format=csvdata&startPeriod=2021-01'
CAPS = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana,binancecoin,dogecoin,ripple'

import csv
import math
from datetime import date, timedelta
from xml.etree import ElementTree as ET

# Single currency areas only. Exclude CNY and individual euro-area members.
CODES = dict(pair.split(':') for pair in """
USA:USD EMU:EUR GBR:GBP JPN:JPY CAN:CAD AUS:AUD KOR:KRW HKG:HKD
IND:INR BRA:BRL RUS:RUB CHE:CHF MEX:MXN TWN:TWD SGP:SGD IDN:IDR
SAU:SAR ARE:AED THA:THB ISR:ILS MYS:MYR SWE:SEK NOR:NOK DNK:DKK
ZAF:ZAR POL:PLN TUR:TRY NZL:NZD PHL:PHP ARG:ARS CHL:CLP COL:COP
EGY:EGP PAK:PKR BGD:BDT VNM:VND CZE:CZK HUN:HUF ROU:RON KWT:KWD
QAT:QAR NGA:NGN PER:PEN KAZ:KZT UKR:UAH
""".split())


def daily(raw, now):
    rates = {}
    annual_usd = {}
    for cube in ET.fromstring(raw).iter():
        d = cube.get('time')
        if not d or not '2021' <= d <= now.date().isoformat():
            continue
        row = {p.get('currency'):float(p.get('rate')) for p in cube}
        row['EUR'] = 1
        if row.get('USD',0)>0:
            for code,value in row.items():
                if value>0 and math.isfinite(value):
                    annual_usd.setdefault((code,d[:4]),[]).append(value/row['USD'])
        if d < (now.date()-timedelta(days=420)).isoformat():
            continue
        if row.get('CNY',0)>0:
            for code, value in row.items():
                if value>0 and math.isfinite(value):
                    rates.setdefault(code,{})[d] = row['CNY']/value
    rates['_annual']={k:sum(v)/len(v) for k,v in annual_usd.items() if len(v)>=225}
    return rates


def annual(raw):
    meta,rows=json.loads(raw)
    if int(meta['pages'])!=1:
        raise ValueError('incomplete monetary data')
    return {(r['countryiso3code'],r['date']):r['value'] for r in rows
            if r.get('value') and r['value']>0 and r['countryiso3code'] in CODES}


BOC='https://www.bankofcanada.ca/valet/observations/V41552785/json?start_date=2021-01-01'


def canadian(raw):
    # Bank of Canada monthly gross M3, millions CAD.
    return {r['d'][:4]:float(r['V41552785']['v'])*1e6 for r in json.loads(raw)['observations']
            if r['d'][5:7]=='12' and r.get('V41552785',{}).get('v')}


def collect(fetch,now):
    def read(job):
        url,decode=job
        for _ in range(2):
            try:
                if 'downloadformat=csv' in url:
                    with urlopen(url,timeout=45) as response:
                        return decode(response.read())
                return decode(fetch(url))
            except (BadZipFile, StopIteration, OSError, ValueError, KeyError, IndexError, TypeError, ET.ParseError, csv.Error):
                continue
        print('Unavailable currency source',url)
        return {}
    def wb(series):
        return WB.format(series,start=2021,end=now.year)
    def archive(series):
        return 'https://api.worldbank.org/v2/en/indicator/'+series+'?downloadformat=csv',bulk
    jobs={
        'rates':(ECB,lambda raw:daily(raw,now)),
        'caps':(CAPS,lambda raw:{r['symbol'].upper():r['market_cap'] for r in json.loads(raw)
                               if r.get('market_cap',0)>0 and r['symbol'].upper() in {'BTC','ETH','BNB','SOL','XRP','DOGE'}}),
        'canada':(BOC,canadian),
        'euro':(M3,lambda raw:{r['TIME_PERIOD'][:4]:float(r['OBS_VALUE'])*10**int(r['UNIT_MULT'])
                               for r in csv.DictReader(raw.splitlines()) if r['TIME_PERIOD'].endswith('-12') and r['OBS_VALUE']}),
        'local':archive('FM.LBL.BMNY.CN'),
        'fx':archive('PA.NUS.FCRF'),
        'ratio':archive('FM.LBL.BMNY.GD.ZS'),
        'gdp':(wb('NY.GDP.MKTP.CD'),annual),
    }
    with ThreadPoolExecutor(max_workers=8) as pool:
        return dict(zip(jobs,pool.map(read,jobs.values())))


def apply(data, previous, feeds, now, parse):
    data['caps']=feeds['caps']
    if not data['caps'] and previous.get('capsAsOf','')>= (now-timedelta(days=1)).isoformat():
        data['caps']=previous.get('caps',{})
        data['capsAsOf']=previous['capsAsOf']
    elif data['caps']:
        data['capsAsOf']=now.isoformat()
    ranking=rank(feeds,now)
    old=previous.get('moneyRanking') or {}
    if (old.get('year',''),old.get('count',0))>((ranking or {}).get('year',''),(ranking or {}).get('count',0)) and len(old.get('usd',{}))==10:
        ranking=old
    # Last verified full common-year calculation, GitHub Actions run 50460492181.
    if now.year>2021 and (not ranking or ranking['year']=='2021' and ranking['count']<40):
        ranking=json.loads(Path(__file__).with_name('config').joinpath('money-50460492181.json').read_text())
    data['moneyRanking']=ranking
    rates=feeds['rates']
    crosses={}
    # If the annual feed is unavailable, retain verified quotations without a ranking claim.
    currencies=list((ranking or {}).get('usd',{})) or 'USD EUR JPY GBP INR CAD KRW BRL AUD CHF'.split()
    for code in currencies:
        if code not in CODES.values():
            continue
        k='DEXCHUS' if code=='USD' else code+'CNY'
        points=rates.get(code,{})
        if points:
            try:
                raw='observation_date,'+k+'\n'+'\n'.join(f'{d},{v}' for d,v in points.items() if 0<v<100)
                row=parse(k,raw,now)
                crosses[k]=dict(row,status='ok',source=ECB)
                continue
            except (ValueError, IndexError):
                pass
        prior=(previous.get('crosses') or {}).get(k)
        if prior and prior.get('source')==ECB:
            try:
                if 0 <= (now.date()-date.fromisoformat(prior['date'])).days <=21:
                    crosses[k]=dict(prior,status='fallback')
                    continue
            except (TypeError,ValueError,KeyError):
                pass
        if code=='USD' and data['rows'].get(k):
            crosses[k]=data['rows'][k]
    data['crosses']=crosses
    data['fxOrder']=list(crosses)
    print('Monetary ranking',ranking,'Quotes',[(k,r['date']) for k,r in crosses.items()],'Caps',list(data['caps']))


def rank(feeds, now):
    for y in range(now.year-1,2020,-1):
        year=str(y)
        amounts={}
        for region,code in CODES.items():
            key=region,year
            fx=feeds.get('fx',{}).get(key) or feeds.get('rates',{}).get('_annual',{}).get((code,year))
            volume=feeds.get('local',{}).get(key)
            if code=='USD':
                fx=1
            if code=='CAD':
                volume=feeds.get('canada',{}).get(year) or volume
            if code=='EUR':
                volume=feeds.get('euro',{}).get(year) or volume
            if volume and fx:
                amounts[code]=volume/fx
            elif key in feeds['ratio'] and key in feeds['gdp']:
                amounts[code]=feeds['ratio'][key]*feeds['gdp'][key]/100
        if len(amounts)>=20 and set('USD EUR JPY GBP INR CAD KRW AUD BRL'.split())<=amounts.keys():
            ordered=sorted(amounts,key=amounts.get,reverse=True)
            return dict(year=year,count=len(amounts),usd={c:amounts[c] for c in ordered[:10]})
        if amounts: print('Money coverage',year,sorted(amounts))


def bulk(raw):
    from zipfile import ZipFile
    from io import BytesIO
    with ZipFile(BytesIO(raw)) as z:
        name=next(n for n in z.namelist() if n.startswith('API_') and n.endswith('.csv'))
        lines=z.read(name).decode('utf-8-sig').splitlines()
    start=next(i for i,l in enumerate(lines) if 'Country Code' in l)
    return {(r['Country Code'],k):float(v) for r in csv.DictReader(lines[start:])
            if r['Country Code'] in CODES for k,v in r.items() if k and k.isdigit() and int(k)>=2021 and v}
