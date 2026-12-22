"""Brief-only delayed market prices; never replace the main dashboard feeds."""
import json
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from urllib.parse import quote
from zoneinfo import ZoneInfo

SYMBOLS={"DXY":("DX-Y.NYB",""),"CNH":("CNH=X",""),"DEXJPUS":("JPY=X",""),
         "DEXUSEU":("EURUSD=X",""),"BRENT":("BZ=F","美元/桶"),"WTI":("CL=F","美元/桶"),
         "COPPER":("HG=F","美元/磅"),"HSTECH":("HSTECH.HK","点"),"TAIEX":("^TWII","点"),
         "DAX":("^GDAXI","点"),"STOXX50":("^STOXX50E","点")}
def parse(raw, now, symbol, unit):
    r=json.loads(raw)["chart"]["result"][0]; m=r["meta"]
    zone=ZoneInfo(m["exchangeTimezoneName"])
    stamp=datetime.fromtimestamp(m["regularMarketTime"],timezone.utc)
    price=float(m["regularMarketPrice"])
    if not math.isfinite(price) or price<=0 or not -timedelta(minutes=5)<=now-stamp<=timedelta(days=7):
        raise ValueError("invalid price or quote time")
    day=stamp.astimezone(zone).date()
    closes=r["indicators"]["quote"][0]["close"]
    previous=[(t,float(v)) for t,v in zip(r["timestamp"],closes)
              if v is not None and math.isfinite(float(v)) and float(v)>0
              and datetime.fromtimestamp(t,zone).date()<day]
    prior=max(previous)[1] if previous else None
    return dict(price=price,unit=unit,changePercent=(price/prior-1)*100 if prior else None,
                previousClose=prior,asOf=stamp.astimezone(zone).isoformat(),
                dataStatus="delayed" if now-stamp<=timedelta(days=3) else "stale",
                source="Yahoo Finance",sourceUrl="https://finance.yahoo.com/quote/"+quote(symbol,safe=""))
def load(fetch, now):
    def one(item):
        key,(symbol,unit)=item
        for host in ("query1","query2"):
            try:
                return key,parse(fetch(f"https://{host}.finance.yahoo.com/v8/finance/chart/"+quote(symbol,safe="")+"?range=1mo&interval=1d"),now,symbol,unit)
            except Exception as exc:
                print("Brief quote unavailable:",key,type(exc).__name__)
        return key,None
    with ThreadPoolExecutor(max_workers=4) as pool:
        return {k:v for k,v in pool.map(one,SYMBOLS.items()) if v is not None}
