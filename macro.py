"""Keyless public macroeconomic indicators for China (Eastmoney/NBS/PBoC) and US (FRED)."""
import csv
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
import json
import math
from time import sleep

FRED_BASE = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id='
FRED_COSD = '&cosd=2023-01-01'
EM_BASE = ('https://datacenter-web.eastmoney.com/api/data/v1/get'
           '?columns=ALL&pageSize=24&sortColumns=REPORT_DATE&sortTypes=-1&reportName=')
DAY = timedelta(days=1)

# Ordered IDs for display and validation
CN_ORDER = ('CN_CPI', 'CN_PPI', 'CN_GDP', 'CN_PMI', 'CN_NON_PMI', 'CN_M1', 'CN_M2', 'CN_RMB_LOAN')
US_ORDER = ('US_CPI', 'US_CORE_CPI', 'US_PCE', 'US_CORE_PCE', 'US_GDP', 'US_NFP', 'US_UNRATE')
ALL_IDS = CN_ORDER + US_ORDER

# (id, fred_id, name, mode, unit, change_unit, frequency, source_name, max_age_days)
US_SPECS = (
    ('US_CPI', 'CPIAUCSL', 'CPI 同比', 'yoy', '%', '个百分点', '月度', 'BLS / FRED', 150),
    ('US_CORE_CPI', 'CPILFESL', '核心 CPI 同比', 'yoy', '%', '个百分点', '月度', 'BLS / FRED', 150),
    ('US_PCE', 'PCEPI', 'PCE 同比', 'yoy', '%', '个百分点', '月度', 'BEA / FRED', 150),
    ('US_CORE_PCE', 'PCEPILFE', '核心 PCE 同比', 'yoy', '%', '个百分点', '月度', 'BEA / FRED', 150),
    ('US_GDP', 'A191RL1Q225SBEA', '实际 GDP 折年季率', 'quarter_rate', '%', '个百分点', '季度', 'BEA / FRED', 240),
    ('US_NFP', 'PAYEMS', '新增非农就业', 'mom_diff', '千人', '千人', '月度', 'BLS / FRED', 150),
    ('US_UNRATE', 'UNRATE', '失业率', 'level', '%', '个百分点', '月度', 'BLS / FRED', 150),
)

EM_REPORTS = (
    ('RPT_ECONOMY_CPI', 'https://data.eastmoney.com/cjsj/cpi.html', '国家统计局 / 东方财富'),
    ('RPT_ECONOMY_PPI', 'https://data.eastmoney.com/cjsj/ppi.html', '国家统计局 / 东方财富'),
    ('RPT_ECONOMY_GDP', 'https://data.eastmoney.com/cjsj/gdp.html', '国家统计局 / 东方财富'),
    ('RPT_ECONOMY_PMI', 'https://data.eastmoney.com/cjsj/pmi.html', '国家统计局 / 东方财富'),
    ('RPT_ECONOMY_CURRENCY_SUPPLY', 'https://data.eastmoney.com/cjsj/hbgyl.html', '中国人民银行 / 东方财富'),
    ('RPT_ECONOMY_RMB_LOAN', 'https://data.eastmoney.com/cjsj/xzxd.html', '中国人民银行 / 东方财富'),
)

MAX_AGE = {
    'CN_GDP': 240,
    'US_GDP': 240,
}


def finite(value):
    if value is None or value == '':
        return None
    n = float(value)
    if not math.isfinite(n):
        return None
    return n


def format_month(d):
    return f'{d.year}-{d.month:02d}'


def format_quarter(d):
    q = (d.month - 1) // 3 + 1
    return f'{d.year} Q{q}'


def parse_fred_csv(fred_id, raw, today):
    rows = csv.reader(raw.splitlines())
    header = next(rows, None)
    if header != ['observation_date', fred_id]:
        raise ValueError(f'Unexpected FRED header for {fred_id}')
    points = {}
    for stamp, val in rows:
        if val in ('', '.'):
            continue
        d = date.fromisoformat(stamp)
        n = finite(val)
        if n is None or d > today:
            continue
        points[d] = n
    if len(points) < 2:
        raise ValueError(f'Insufficient FRED observations for {fred_id}')
    return points


def build_us_indicator(spec, raw, now):
    key, fred_id, name, mode, unit, change_unit, frequency, source_name, max_age = spec
    today = now.date()
    points = parse_fred_csv(fred_id, raw, today)
    days = sorted(points)
    latest = days[-1]
    if today - latest > max_age * DAY:
        raise ValueError(f'Stale FRED macro series: {fred_id}')

    history = []
    if mode == 'yoy':
        series = []
        for d in days:
            prev_year = date(d.year - 1, d.month, 1)
            if prev_year in points and points[prev_year] > 0:
                yoy = round((points[d] / points[prev_year] - 1) * 100, 2)
                series.append((d, yoy))
        if len(series) < 2:
            raise ValueError(f'Insufficient YoY series for {fred_id}')
        latest, value = series[-1]
        _, prev_val = series[-2]
        change = round(value - prev_val, 2)
        prev_month = days[-2]
        mom = round((points[latest] / points[prev_month] - 1) * 100, 2) if points[prev_month] > 0 else None
        detail = f'环比 {mom:+.2f}%' if mom is not None else ''
        period = format_month(latest)
        history = [[format_month(d), v] for d, v in series[-12:]]

    elif mode == 'quarter_rate':
        value = round(points[latest], 2)
        prev_val = round(points[days[-2]], 2)
        change = round(value - prev_val, 2)
        detail = f'季调折年 · 前值 {prev_val:.1f}%'
        period = format_quarter(latest)
        history = [[format_quarter(d), round(points[d], 2)] for d in days[-12:]]

    elif mode == 'mom_diff':
        if len(days) < 3:
            raise ValueError(f'Insufficient diff series for {fred_id}')
        diffs = [(days[i], round(points[days[i]] - points[days[i - 1]], 1))
                 for i in range(1, len(days))]
        latest, value = diffs[-1]
        _, prev_val = diffs[-2]
        change = round(value - prev_val, 1)
        detail = f'前值 {prev_val:+.0f} 千人 · 总就业 {points[latest] / 1000:.2f} 百万'
        period = format_month(latest)
        history = [[format_month(d), v] for d, v in diffs[-12:]]

    elif mode == 'level':
        value = round(points[latest], 2)
        prev_val = round(points[days[-2]], 2)
        change = round(value - prev_val, 2)
        detail = f'前值 {prev_val:.1f}%'
        period = format_month(latest)
        history = [[format_month(d), round(points[d], 2)] for d in days[-12:]]

    else:
        raise ValueError(f'Unknown mode: {mode}')

    return dict(
        id=key,
        region='US',
        name=name,
        period=period,
        date=latest.isoformat(),
        value=value,
        unit=unit,
        previous=prev_val,
        change=change,
        changeUnit=change_unit,
        detail=detail,
        frequency=frequency,
        source=source_name,
        sourceUrl='https://fred.stlouisfed.org/series/' + fred_id,
        fetched=now.isoformat(),
        status='ok',
        history=history,
    )


def parse_em_rows(raw, today):
    payload = json.loads(raw)
    data = (payload.get('result') or {}).get('data')
    if not isinstance(data, list) or not data:
        raise ValueError('Missing Eastmoney macro data')
    parsed = []
    for row in data:
        if not isinstance(row, dict) or not row.get('REPORT_DATE'):
            continue
        d = date.fromisoformat(str(row['REPORT_DATE'])[:10])
        if d > today:
            continue
        parsed.append((d, row))
    parsed.sort(key=lambda pair: pair[0])
    if not parsed:
        raise ValueError('No valid Eastmoney macro rows')
    return parsed


def build_cn_indicators(report_name, page_url, source_name, raw, now):
    today = now.date()
    rows = parse_em_rows(raw, today)
    out = {}

    def make(key, name, field, unit, change_unit, frequency, detail_fn, period_fn=None, max_age=150):
        series = []
        for d, row in rows:
            val = finite(row.get(field))
            if val is not None:
                series.append((d, round(val, 2), row))
        if not series:
            return
        latest_d, value, latest_row = series[-1]
        if today - latest_d > max_age * DAY:
            return
        prev_val = series[-2][1] if len(series) >= 2 else None
        change = round(value - prev_val, 2) if prev_val is not None else None
        period = period_fn(latest_d, latest_row) if period_fn else format_month(latest_d)
        hist = [[period_fn(d, r) if period_fn else format_month(d), v] for d, v, r in series[-12:]]
        out[key] = dict(
            id=key,
            region='CN',
            name=name,
            period=period,
            date=latest_d.isoformat(),
            value=value,
            unit=unit,
            previous=prev_val,
            change=change,
            changeUnit=change_unit,
            detail=detail_fn(latest_row, prev_val),
            frequency=frequency,
            source=source_name,
            sourceUrl=page_url,
            fetched=now.isoformat(),
            status='ok',
            history=hist,
        )

    if report_name == 'RPT_ECONOMY_CPI':
        def cpi_detail(row, _prev):
            mom = finite(row.get('NATIONAL_SEQUENTIAL'))
            return f'环比 {mom:+.1f}%' if mom is not None else ''
        make('CN_CPI', 'CPI 同比', 'NATIONAL_SAME', '%', '个百分点', '月度', cpi_detail)

    elif report_name == 'RPT_ECONOMY_PPI':
        def ppi_detail(row, _prev):
            acc = finite(row.get('BASE_ACCUMULATE'))
            return f'累计同比 {acc - 100:+.1f}%' if acc is not None else ''
        make('CN_PPI', 'PPI 同比', 'BASE_SAME', '%', '个百分点', '月度', ppi_detail)

    elif report_name == 'RPT_ECONOMY_GDP':
        def gdp_period(d, row):
            label = str(row.get('TIME') or '').strip()
            return label if label else format_quarter(d)
        def gdp_detail(row, _prev):
            amt = finite(row.get('DOMESTICL_PRODUCT_BASE'))
            return f'累计 {amt / 10000:.2f} 万亿元' if amt is not None else ''
        make('CN_GDP', 'GDP 累计同比', 'SUM_SAME', '%', '个百分点', '季度',
             gdp_detail, period_fn=gdp_period, max_age=240)

    elif report_name == 'RPT_ECONOMY_PMI':
        make('CN_PMI', '制造业 PMI', 'MAKE_INDEX', '点', '点', '月度',
             lambda _r, prev: f'前值 {prev:.1f} · 50 荣枯线' if prev is not None else '50 荣枯线')
        make('CN_NON_PMI', '非制造业 PMI', 'NMAKE_INDEX', '点', '点', '月度',
             lambda _r, prev: f'前值 {prev:.1f} · 50 荣枯线' if prev is not None else '50 荣枯线')

    elif report_name == 'RPT_ECONOMY_CURRENCY_SUPPLY':
        def m1_detail(row, _prev):
            amt = finite(row.get('CURRENCY'))
            return f'余额 {amt / 10000:.2f} 万亿元' if amt is not None else ''
        def m2_detail(row, _prev):
            amt = finite(row.get('BASIC_CURRENCY'))
            return f'余额 {amt / 10000:.2f} 万亿元' if amt is not None else ''
        make('CN_M1', 'M1 同比', 'CURRENCY_SAME', '%', '个百分点', '月度', m1_detail)
        make('CN_M2', 'M2 同比', 'BASIC_CURRENCY_SAME', '%', '个百分点', '月度', m2_detail)

    elif report_name == 'RPT_ECONOMY_RMB_LOAN':
        def loan_detail(row, _prev):
            parts = []
            yoy = finite(row.get('RMB_LOAN_SAME'))
            acc = finite(row.get('RMB_LOAN_ACCUMULATE'))
            if yoy is not None:
                parts.append(f'同比 {yoy:+.1f}%')
            if acc is not None:
                parts.append(f'年内累计 {acc / 10000:.2f} 万亿')
            return ' · '.join(parts)
        make('CN_RMB_LOAN', '新增人民币贷款', 'RMB_LOAN', '亿元', '亿元', '月度', loan_detail)

    return out


def validate(key, row, now):
    if not isinstance(row, dict) or key not in ALL_IDS:
        raise ValueError
    required = {
        'id', 'region', 'name', 'period', 'date', 'value', 'unit',
        'previous', 'change', 'changeUnit', 'detail', 'frequency',
        'source', 'sourceUrl', 'fetched', 'status',
    }
    optional = {'history'}
    if set(row) - optional != required:
        raise ValueError
    fetched = datetime.fromisoformat(row['fetched'])
    obs = date.fromisoformat(row['date'])
    max_age = MAX_AGE.get(key, 150)
    if not (row['id'] == key
            and row['region'] in ('CN', 'US')
            and date(2000, 1, 1) <= obs <= now.date()
            and now.date() - obs <= max_age * DAY
            and fetched <= now
            and row['status'] in ('ok', 'fallback')
            and type(row['value']) in (int, float) and math.isfinite(row['value'])
            and (row['previous'] is None or (type(row['previous']) in (int, float) and math.isfinite(row['previous'])))
            and (row['change'] is None or (type(row['change']) in (int, float) and math.isfinite(row['change'])))
            and isinstance(row['sourceUrl'], str) and row['sourceUrl'].startswith('https://')):
        raise ValueError
    return row


def load_macro(download, now, previous):
    """Fetch China and US macroeconomic indicators independently with per-item fallback."""
    previous = previous if isinstance(previous, dict) else {}
    rows = {}

    def get_old(key):
        try:
            return validate(key, previous[key], now)
        except (KeyError, ValueError, TypeError, OverflowError):
            return None

    def fetch_with_retry(url):
        try:
            return download(url)
        except OSError:
            sleep(2)
            return download(url)

    def load_us_item(spec):
        key, fred_id, *_ = spec
        old = get_old(key)
        try:
            raw = fetch_with_retry(FRED_BASE + fred_id + FRED_COSD)
            fresh = build_us_indicator(spec, raw, now)
            validate(key, fresh, now)
            if old and fresh['date'] < old['date']:
                raise ValueError('Date regression')
            rows[key] = fresh
        except Exception as error:
            rows[key] = dict(old, status='fallback') if old else None
            print('Macro', key, type(error).__name__, 'fallback' if old else 'missing')

    def load_cn_report(report_info):
        report_name, page_url, source_name = report_info
        report_keys = {
            'RPT_ECONOMY_CPI': ('CN_CPI',),
            'RPT_ECONOMY_PPI': ('CN_PPI',),
            'RPT_ECONOMY_GDP': ('CN_GDP',),
            'RPT_ECONOMY_PMI': ('CN_PMI', 'CN_NON_PMI'),
            'RPT_ECONOMY_CURRENCY_SUPPLY': ('CN_M1', 'CN_M2'),
            'RPT_ECONOMY_RMB_LOAN': ('CN_RMB_LOAN',),
        }[report_name]
        try:
            raw = fetch_with_retry(EM_BASE + report_name)
            built = build_cn_indicators(report_name, page_url, source_name, raw, now)
        except Exception as error:
            print('Macro', report_name, type(error).__name__)
            built = {}
        for key in report_keys:
            old = get_old(key)
            fresh = built.get(key)
            try:
                if not fresh:
                    raise ValueError('Missing indicator')
                validate(key, fresh, now)
                if old and fresh['date'] < old['date']:
                    raise ValueError('Date regression')
                rows[key] = fresh
            except Exception:
                rows[key] = dict(old, status='fallback') if old else None

    with ThreadPoolExecutor(max_workers=4) as pool:
        us_futures = [pool.submit(load_us_item, spec) for spec in US_SPECS]
        cn_futures = [pool.submit(load_cn_report, rep) for rep in EM_REPORTS]
        for future in us_futures + cn_futures:
            future.result()

    return {key: rows.get(key) for key in ALL_IDS}
