"""Keyless Fear & Greed indices for US equities (CNN) and China A-shares (transparent 5-factor model)."""
from bisect import bisect_right
from datetime import date, datetime, timedelta, timezone
import json
import math
import statistics
from urllib.request import Request, urlopen

DAY = timedelta(days=1)
MAX_FALLBACK_AGE = timedelta(days=7)

CNN_GRAPH_URL = 'https://production.dataviz.cnn.io/index/fearandgreed/graphdata'
CNN_CURRENT_URL = 'https://production.dataviz.cnn.io/index/fearandgreed/current'
CNN_PAGE_URL = 'https://edition.cnn.com/markets/fear-and-greed'
CNN_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Referer': 'https://edition.cnn.com/markets/fear-and-greed',
}

CNN_COMPONENTS = (
    ('market_momentum_sp500', '市场动量（标普500 / 125日均线）'),
    ('stock_price_strength', '股价强度（52周新高 / 新低）'),
    ('stock_price_breadth', '股价广度（上涨 / 下跌成交量）'),
    ('put_call_options', '看跌 / 看涨期权比'),
    ('market_volatility_vix', '市场波动率（VIX / 50日均线）'),
    ('safe_haven_demand', '避险资产需求（股债 20 日差）'),
    ('junk_bond_demand', '垃圾债需求（高收益债利差）'),
)


def rating_from_score(score):
    if score < 25:
        return 'extreme_fear', '极度恐惧'
    if score < 45:
        return 'fear', '恐惧'
    if score <= 55:
        return 'neutral', '中性'
    if score <= 75:
        return 'greed', '贪婪'
    return 'extreme_greed', '极度贪婪'


def clamp_score(value):
    return round(max(0.0, min(100.0, float(value))), 1)


def _finite_score(val):
    if val is None:
        return None
    n = float(val)
    if not math.isfinite(n) or not (0 <= n <= 100):
        return None
    return round(n, 1)


def download_cnn(url):
    req = Request(url, headers=CNN_HEADERS)
    with urlopen(req, timeout=20) as response:
        return response.read().decode('utf-8-sig')


def parse_cnn(raw, now):
    payload = json.loads(raw)
    node = payload.get('fear_and_greed') if isinstance(payload, dict) and 'fear_and_greed' in payload else payload
    if not isinstance(node, dict) or node.get('score') is None:
        raise ValueError('Missing CNN Fear & Greed score')

    score = _finite_score(node.get('score'))
    if score is None:
        raise ValueError('Invalid CNN score')

    ts_raw = node.get('timestamp')
    if ts_raw:
        as_of_dt = datetime.fromisoformat(str(ts_raw).replace('Z', '+00:00'))
        if as_of_dt.tzinfo is None:
            as_of_dt = as_of_dt.replace(tzinfo=timezone.utc)
        if as_of_dt > now + timedelta(hours=1) or now - as_of_dt > timedelta(days=14):
            raise ValueError('Invalid CNN timestamp')
        as_of = as_of_dt.isoformat()
        obs_date = as_of_dt.date().isoformat()
    else:
        as_of = now.isoformat()
        obs_date = now.date().isoformat()

    rating_key, rating_label = rating_from_score(score)
    components = []
    if isinstance(payload, dict):
        for comp_key, comp_name in CNN_COMPONENTS:
            comp = payload.get(comp_key)
            if isinstance(comp, dict) and comp.get('score') is not None:
                c_score = _finite_score(comp.get('score'))
                if c_score is not None:
                    _, c_label = rating_from_score(c_score)
                    components.append(dict(
                        id=comp_key,
                        name=comp_name,
                        score=c_score,
                        ratingLabel=c_label,
                    ))

    return dict(
        id='US_FEAR_GREED',
        market='US',
        name='美股恐贪指数',
        score=score,
        rating=rating_key,
        ratingLabel=rating_label,
        previousClose=_finite_score(node.get('previous_close')),
        previous1Week=_finite_score(node.get('previous_1_week')),
        previous1Month=_finite_score(node.get('previous_1_month')),
        previous1Year=_finite_score(node.get('previous_1_year')),
        components=components,
        methodology='CNN Business 官方 7 因子恐慌贪婪指数',
        source='CNN Fear & Greed',
        sourceUrl=CNN_PAGE_URL,
        date=obs_date,
        asOf=as_of,
        fetched=now.isoformat(),
        status='ok',
    )


def _percentile_rank(window, current):
    if len(window) < 5:
        return 50.0
    below = sum(1 for x in window if x < current)
    equal = sum(1 for x in window if x == current)
    return 100.0 * (below + 0.5 * equal) / len(window)


def _compute_rsi(prices, period=14):
    if len(prices) <= period:
        return None
    gains = []
    losses = []
    for i in range(len(prices) - period, len(prices)):
        diff = prices[i] - prices[i - 1]
        gains.append(max(diff, 0.0))
        losses.append(max(-diff, 0.0))
    avg_gain = sum(gains) / period
    avg_loss = sum(losses) / period
    if avg_gain == 0 and avg_loss == 0:
        return 50.0
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return 100.0 - (100.0 / (1.0 + rs))


def _history_map(row):
    if not isinstance(row, dict):
        return {}
    hist = row.get('history')
    if not isinstance(hist, list):
        return {}
    out = {}
    for entry in hist:
        if isinstance(entry, (list, tuple)) and len(entry) >= 2:
            try:
                d = date.fromisoformat(str(entry[0])[:10])
                v = float(entry[1])
                if math.isfinite(v) and v > 0:
                    out[d] = v
            except (TypeError, ValueError):
                continue
    return out


def compute_ashare_sentiment(asia_rows, now):
    """Compute a transparent 0-100 A-share Fear & Greed composite from verified daily series."""
    if not isinstance(asia_rows, dict):
        return None
    csi_map = _history_map(asia_rows.get('CSI300'))
    sh_map = _history_map(asia_rows.get('SHANGHAI'))
    cyb_map = _history_map(asia_rows.get('CHINEXT'))
    if not csi_map or not sh_map:
        return None

    common_days = sorted(set(csi_map) & set(sh_map))
    if len(common_days) < 60:
        return None

    csi = [csi_map[d] for d in common_days]
    sh = [sh_map[d] for d in common_days]
    cyb = [cyb_map.get(d) for d in common_days]

    # Pre-compute daily factor raw values across history so we can rank in rolling 1Y window
    mom_raw = [None] * len(common_days)
    vol_ratio = [None] * len(common_days)
    risk_raw = [None] * len(common_days)
    pos_score = [None] * len(common_days)
    rsi_score = [None] * len(common_days)

    daily_ret = [None] + [
        (csi[i] / csi[i - 1] - 1.0) if csi[i - 1] > 0 else 0.0
        for i in range(1, len(common_days))
    ]
    vol20 = [None] * len(common_days)
    for i in range(len(common_days)):
        ma_win = min(125, i + 1)
        if ma_win >= 20:
            ma = sum(csi[i - ma_win + 1:i + 1]) / ma_win
            if ma > 0:
                mom_raw[i] = (csi[i] / ma - 1.0) * 100.0
        pos_win = sh[max(0, i - 249):i + 1]
        lo, hi = min(pos_win), max(pos_win)
        pos_score[i] = 50.0 if hi <= lo else 100.0 * (sh[i] - lo) / (hi - lo)

        if i >= 20:
            rets = [r for r in daily_ret[i - 19:i + 1] if r is not None]
            if len(rets) >= 15:
                vol20[i] = statistics.pstdev(rets) * math.sqrt(252) * 100.0
        if i >= 20 and cyb[i] and cyb[i - 20] and csi[i - 20] > 0:
            cyb_r = cyb[i] / cyb[i - 20] - 1.0
            csi_r = csi[i] / csi[i - 20] - 1.0
            risk_raw[i] = (cyb_r - csi_r) * 100.0
        if i >= 14:
            rsi_score[i] = _compute_rsi(csi[:i + 1], 14)

    for i in range(len(common_days)):
        if vol20[i] is None:
            continue
        v_hist = [v for v in vol20[max(0, i - 59):i + 1] if v is not None]
        if len(v_hist) >= 10:
            mean_v = sum(v_hist) / len(v_hist)
            if mean_v > 0:
                vol_ratio[i] = vol20[i] / mean_v

    # Score each trading day using expanding/rolling 250-day percentile ranks (0..100)
    daily_scores = {}
    latest_components = []
    for i, d in enumerate(common_days):
        if i < 30:
            continue
        start = max(0, i - 249)
        weighted = []

        if mom_raw[i] is not None:
            w = [x for x in mom_raw[start:i + 1] if x is not None]
            s = clamp_score(_percentile_rank(w, mom_raw[i]))
            weighted.append(('cn_momentum', '趋势动量（沪深300 / 125日均线）', s, 0.25))

        if pos_score[i] is not None:
            s = clamp_score(pos_score[i])
            weighted.append(('cn_52w_pos', '52周区间位置（上证指数）', s, 0.20))

        if risk_raw[i] is not None:
            w = [x for x in risk_raw[start:i + 1] if x is not None]
            s = clamp_score(_percentile_rank(w, risk_raw[i]))
            weighted.append(('cn_risk_appetite', '成长风险偏好（创业板 / 沪深300）', s, 0.20))

        if vol_ratio[i] is not None:
            w = [x for x in vol_ratio[start:i + 1] if x is not None]
            # Lower volatility ratio => calmer/greedier; spike in volatility => fear
            s = clamp_score(100.0 - _percentile_rank(w, vol_ratio[i]))
            weighted.append(('cn_volatility', '实现波动率反向（沪深300 20日波动）', s, 0.20))

        if rsi_score[i] is not None:
            s = clamp_score(rsi_score[i])
            weighted.append(('cn_rsi14', '短期强弱动能（沪深300 RSI-14）', s, 0.15))

        total_w = sum(item[3] for item in weighted)
        if total_w <= 0:
            continue
        comp_score = round(sum(item[2] * item[3] for item in weighted) / total_w, 1)
        daily_scores[d] = comp_score
        if i == len(common_days) - 1:
            latest_components = [
                dict(id=cid, name=cname, score=cscore, ratingLabel=rating_from_score(cscore)[1])
                for cid, cname, cscore, _ in weighted
            ]

    if not daily_scores:
        return None

    score_days = sorted(daily_scores)
    latest_d = score_days[-1]
    score = daily_scores[latest_d]
    rating_key, rating_label = rating_from_score(score)

    def lookup(target_day):
        idx = bisect_right(score_days, target_day)
        return daily_scores[score_days[idx - 1]] if idx else None

    csi_row = asia_rows.get('CSI300') or {}
    quote_time = csi_row.get('quoteTime')
    status = 'fallback' if csi_row.get('status') == 'fallback' else 'ok'

    return dict(
        id='CN_FEAR_GREED',
        market='CN',
        name='A 股恐贪指数',
        score=score,
        rating=rating_key,
        ratingLabel=rating_label,
        previousClose=lookup(latest_d - DAY),
        previous1Week=lookup(latest_d - 7 * DAY),
        previous1Month=lookup(latest_d - 30 * DAY),
        previous1Year=lookup(latest_d - 365 * DAY),
        components=latest_components,
        methodology='公开行情 5 因子合成（沪深300 125日动量、上证 52 周位置、创业板/沪深300 风险偏好、20日波动率反向、RSI-14）',
        source='A 股合成情绪模型',
        sourceUrl='https://gu.qq.com/sh000300',
        date=latest_d.isoformat(),
        quoteTime=quote_time,
        asOf=now.isoformat(),
        fetched=now.isoformat(),
        status=status,
    )


def validate(item, now):
    if not isinstance(item, dict):
        raise ValueError
    required = {
        'id', 'market', 'name', 'score', 'rating', 'ratingLabel',
        'previousClose', 'previous1Week', 'previous1Month', 'previous1Year',
        'components', 'methodology', 'source', 'sourceUrl', 'date', 'asOf', 'fetched', 'status',
    }
    if not required.issubset(item):
        raise ValueError
    fetched = datetime.fromisoformat(item['fetched'])
    if fetched > now + timedelta(minutes=5) or now - fetched > MAX_FALLBACK_AGE:
        raise ValueError
    if _finite_score(item['score']) is None or item['status'] not in ('ok', 'fallback'):
        raise ValueError
    if not isinstance(item['sourceUrl'], str) or not item['sourceUrl'].startswith('https://'):
        raise ValueError
    return item


def load_sentiment(asia_rows, now, previous=None, cnn_fetch=None):
    """Load US Fear & Greed (CNN official) and China A-share Fear & Greed (5-factor composite)."""
    previous = previous if isinstance(previous, dict) else {}
    fetcher = cnn_fetch or download_cnn

    def get_old(key):
        try:
            return validate(previous.get(key), now)
        except (KeyError, ValueError, TypeError, OverflowError):
            return None

    us_old = get_old('us')
    us_item = None
    last_error = None
    for url in (CNN_GRAPH_URL, CNN_CURRENT_URL):
        try:
            fresh = parse_cnn(fetcher(url), now)
            validate(fresh, now)
            us_item = fresh
            break
        except Exception as error:
            last_error = error
    if us_item is None:
        us_item = dict(us_old, status='fallback') if us_old else None
        print('Sentiment US', type(last_error).__name__ if last_error else 'Error',
              'fallback' if us_old else 'missing')

    cn_old = get_old('cn')
    try:
        cn_item = compute_ashare_sentiment(asia_rows, now)
        if cn_item:
            validate(cn_item, now)
        elif cn_old:
            cn_item = dict(cn_old, status='fallback')
    except Exception as error:
        print('Sentiment CN', type(error).__name__, 'fallback' if cn_old else 'missing')
        cn_item = dict(cn_old, status='fallback') if cn_old else None

    return dict(us=us_item, cn=cn_item)


def load_crypto_sentiment(fetch, now):
    """Alternative.me daily Bitcoin sentiment, indexed by exact UTC observation day."""
    labels = {'Extreme Fear': '极度恐惧', 'Fear': '恐惧', 'Neutral': '中性',
              'Greed': '贪婪', 'Extreme Greed': '极度贪婪'}
    try:
        data = json.loads(fetch('https://api.alternative.me/fng/?limit=370'))['data']
        history = {}
        for row in data:
            timestamp = datetime.fromtimestamp(int(row['timestamp']), timezone.utc)
            score = int(str(row['value']))
            if timestamp <= now and 0 <= score <= 100:
                history[timestamp.date()] = (score, labels[row['value_classification']])
        day = max(history)
        if now.astimezone(timezone.utc).date() - day > DAY:
            return None
        score, label = history[day]
        def prior(months):
            first = day.replace(day=1)
            for _ in range(months):
                last = first - DAY
                first = last.replace(day=1)
            return history.get(first.replace(day=min(day.day, last.day)), (None,))[0]
        return dict(name='加密恐贪指数', source='Alternative.me',
                    sourceUrl='https://alternative.me/crypto/fear-and-greed-index/',
                    date=day.isoformat(), score=score, ratingLabel=label, status='ok',
                    previousClose=history.get(day-DAY, (None,))[0],
                    previous1Week=history.get(day-7*DAY, (None,))[0],
                    previous1Month=prior(1), previous1Year=prior(12),
                    history=[[d.isoformat(), history[d][0]] for d in sorted(history) if d >= day-29*DAY])
    except (KeyError, TypeError, ValueError, OverflowError, OSError, RuntimeError):
        return None
