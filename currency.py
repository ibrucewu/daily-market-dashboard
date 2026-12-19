"""Annual monetary aggregates and daily RMB cross rates."""
import json
from concurrent.futures import ThreadPoolExecutor

WB = 'https://api.worldbank.org/v2/country/all/indicator/{}?format=json&date=2022:2026&per_page=2000'
ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml'
M3 = 'https://data-api.ecb.europa.eu/service/data/BSI/M.U2.Y.V.M30.X.1.U2.2300.Z01.E?format=csvdata&startPeriod=2022-01'
CAPS = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana,binancecoin,dogecoin,ripple'

def sources(fetch):
    def read(url):
        try:
            data=fetch(url)
            if url==M3:print("M3 sample",data[:680])
            print('Currency feed', url, len(data),data[:80])
            if url.startswith('https://api.worldbank'):
                rows=json.loads(data)[1]
                print(url, sorted([(r['countryiso3code'],r['date'],r['value']) for r in rows if r['countryiso3code'] in 'USA JPN GBR KOR IND BRA CAN AUS CHE RUS EMU FRA DEU HKG'.split() and r['value']]))
            return data
        except Exception as e:
            print('Currency feed',url,type(e).__name__,str(e)[:80])
    with ThreadPoolExecutor(max_workers=4) as pool:
        return list(pool.map(read,[WB.format('FM.LBL.BMNY.GD.ZS'),WB.format('FM.LBL.BMNY.CN'),WB.format('FM.LBL.BMNY.GD.ZS').replace('2022:2026','2024'),M3]))
