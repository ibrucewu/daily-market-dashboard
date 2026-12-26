"""Key-gated, OpenAI-compatible AI market briefing & per-module summary generator (default: DeepSeek)."""
from datetime import datetime, timedelta
import hashlib
import json
import os
import re
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from market_calendar import calendar_facts

# provider -> (default_base_url, default_model, display_name)
PROVIDERS = {
    'deepseek': ('https://api.deepseek.com', 'deepseek-chat', 'DeepSeek'),
    'openai': ('https://api.openai.com/v1', 'gpt-4o-mini', 'OpenAI'),
    'qwen': ('https://dashscope.aliyuncs.com/compatible-mode/v1', 'qwen-plus', '通义千问'),
    'openrouter': ('https://openrouter.ai/api/v1', 'deepseek/deepseek-chat', 'OpenRouter'),
}

MODULE_IDS = (
    'stocks', 'news', 'calendar', 'chart', 'crypto',
    'oil', 'fx', 'rates', 'macro', 'alerts', 'predictions',
)

DEFAULT_REFRESH_HOURS = 3.0
MAX_FALLBACK_AGE = timedelta(hours=24)
MAJOR_MOVE_THRESHOLD = 2.0
DISCLAIMER = 'AI 基于当期快照数据自动生成，仅供参考，不构成投资建议。'

SYSTEM_PROMPT = (
    '你是一位严谨、客观的全球金融市场中文日报分析师。'
    '请仅依据用户提供的 JSON 市场快照，一次性输出全市场研判及各细分模块的中文总结。\n'
    '硬性规则：\n'
    '1. 严禁编造任何输入中未提供的价格、涨跌幅、日期、政策、日程或新闻。\n'
    '2. 明确区分"盘中最新"与"滞后/周度/月度"数据（例如 FRED 外汇按周发布、宏观为月/季度数据），切勿把滞后数据表述成今日盘中异动。\n'
    '3. 若某模块输入数据为空（如 calendar 无待公布事件），必须如实说明"当前快照暂无相关数据"，不得臆测。\n'
    '4. 只作纯数据描述：只陈述数据变化与已观测事实，不作结论性或建议性表述。禁止买入、卖出、加仓、减仓、增持、减持、建仓、清仓、抄底、逃顶、看多、看空、做多、做空、止损、止盈、逢低、追高、抛售、布局、建议、推荐等词句，禁止点位预测或个股推荐。\n'
    '5. 输入含 marketCalendar：status 为 closed 的市场当日休市，其数值为上一交易日收盘，文案必须写明如「美股休市，12月24日收盘上涨…」，不得暗示当日涨跌；early 为提前收盘，注明当地收盘时间。\n'
    '6. 必须严格输出合法 JSON 对象，不得包含多余说明文字，字段结构如下：\n'
    '{\n'
    '  "headline": "一句话概括当前全球市场主线（15-36字）",\n'
    '  "headlineEn": "English version of headline, same data, plain description only",\n'
    '  "summaryEn": "English version of summary, same data",\n'
    '  "sentiment": "风险偏好回暖 | 避险情绪升温 | 通胀担忧抬头 | 震荡分化 | 观望等待（五选一）",\n'
    '  "summary": "2-3句跨资产联动总览（60-140字），点出股、债、汇、商品/加密之间的核心主线",\n'
    '  "highlights": [\n'
    '    {"topic": "4-8字主题标签", "text": "30-75字具体观察，引用输入中的准确数值"}\n'
    '  ],\n'
    '  "watchpoints": [\n'
    '    "25-60字短期关注焦点或风险事件（结合快讯、预警或利率预期）"\n'
    '  ],\n'
    '  "modules": {\n'
    '    "stocks": "全球股市（美股与中日韩指数联动、强弱分化及恐贪情绪，50-110字）",\n'
    '    "news": "新闻快讯核心主线与重点央行/宏观动态提炼（50-110字）",\n'
    '    "calendar": "未来财经日历重点事件概览；若输入 calendar 为空请如实说明（30-90字）",\n'
    '    "chart": "多周期涨跌结构（日变动/本周/年内 YTD 的跨资产趋势对比，50-100字）",\n'
    '    "crypto": "加密货币现货表现、总市值与 BTC/ETH 市占率格局（50-100字）",\n'
    '    "oil": "贵金属（金银现货/期货）与原油（WTI/布伦特）走势及分化（50-110字）",\n'
    '    "fx": "美元与主要货币汇率动向（注明 FRED 周度参考口径，45-100字）",\n'
    '    "rates": "美债各期限收益率、10Y-2Y 利差及美联储政策利率信号（50-110字）",\n'
    '    "macro": "中美最新宏观通胀、增长、就业与货币信贷对比（注明统计期，55-115字）",\n'
    '    "alerts": "原油持续回撤监测状态及美联储/央行政策预警核验现状（45-100字）",\n'
    '    "predictions": "Polymarket 利率决议概率分布与 24 小时预期变化（45-100字）"\n'
    '  }\n'
    '}\n'
    '其中 highlights 输出 3-4 条，watchpoints 输出 2-3 条，modules 必须完整包含全部 11 个键。'
)

FENCE_RE = re.compile(r'^```(?:json)?\s*|\s*```$', re.I)
ADVISORY_RE = re.compile(r'买入|卖出|加仓|减仓|增持|减持|建仓|清仓|抄底|逃顶|看多|看空|做多|做空|止损|止盈|逢低|追高|抛售|布局|建议|推荐|值得关注|可以关注|谨慎参与|积极参与')


def clean_copy(text):
    """Drop whole sentences with conclusive/advisory wording;
    keep only plain data description."""
    parts = re.split(r'(?<=[。；\n])', str(text or ''))
    return ''.join(p for p in parts if not ADVISORY_RE.search(p)).strip(' ，；')


def resolve_config(env=None):
    env = env if env is not None else os.environ
    enabled_raw = str(env.get('AI_ENABLED', 'true')).strip().lower()
    enabled = enabled_raw not in ('0', 'false', 'no', 'off')
    provider = str(env.get('AI_PROVIDER') or 'deepseek').strip().lower()
    default_url, default_model, display_name = PROVIDERS.get(
        provider, ('https://api.deepseek.com', 'deepseek-chat', provider or 'AI')
    )
    api_key = str(env.get('AI_API_KEY') or env.get('DEEPSEEK_API_KEY') or '').strip()
    base_url = str(env.get('AI_BASE_URL') or default_url).strip().rstrip('/')
    model = str(env.get('AI_MODEL') or default_model).strip()
    try:
        refresh_hours = float(env.get('AI_REFRESH_HOURS') or DEFAULT_REFRESH_HOURS)
        if refresh_hours <= 0:
            refresh_hours = DEFAULT_REFRESH_HOURS
    except (TypeError, ValueError):
        refresh_hours = DEFAULT_REFRESH_HOURS
    return dict(
        enabled=enabled and bool(api_key),
        provider=provider,
        providerName=display_name,
        apiKey=api_key,
        baseUrl=base_url,
        model=model,
        refreshHours=refresh_hours,
    )


def _pick_daily(bucket, keys):
    out = {}
    if not isinstance(bucket, dict):
        return out
    for key in keys:
        row = bucket.get(key)
        if not isinstance(row, dict) or row.get('value') is None:
            continue
        changes = row.get('changes') or []
        out[key] = dict(
            value=row['value'],
            date=row.get('quoteTime') or row.get('date'),
            d1=changes[0] if len(changes) > 0 else None,
            wtd=changes[1] if len(changes) > 1 else None,
            ytd=changes[8] if len(changes) > 8 else None,
            status=row.get('status'),
        )
    return out


def build_context(data):
    """Extract compact, verified market snapshot + anomaly signals for AI briefing."""
    rows = data.get('rows') or {}
    us = data.get('us') or {}
    asia = data.get('asia') or {}
    commodities = data.get('commodities') or {}
    crypto_data = data.get('crypto') or {}
    crypto_rows = crypto_data.get('rows') if isinstance(crypto_data, dict) else {}
    crypto_global = crypto_data.get('global') if isinstance(crypto_data, dict) else None
    macro = data.get('macro') or {}
    alerts = data.get('alerts') or {}
    oil_alert = alerts.get('oil')
    if oil_alert is None and isinstance(rows, dict):
        try:
            import v3
            oil_alert = v3.oil_signal(rows)[0]
        except Exception:
            oil_alert = None
    predictions = data.get('predictions') or []
    news = data.get('news') or []
    calendar = data.get('calendar') or []
    sentiment = data.get('sentiment') or {}

    context = dict(
        marketCalendar=calendar_facts(datetime.now(ZoneInfo('Asia/Shanghai')).date()),
        rates_fx_oil=_pick_daily(rows, (
            'DGS10', 'DGS2', 'DGS30', 'DFF', 'DFEDTARL', 'DFEDTARU',
            'DEXCHUS', 'DEXJPUS', 'DEXUSEU', 'DEXUSUK', 'DCOILWTICO', 'DCOILBRENTEU',
        )),
        us=_pick_daily(us, ('SP500', 'NASDAQ100', 'DOW', 'SOX', 'VIX')),
        asia=_pick_daily(asia, ('SHANGHAI', 'CHINEXT', 'CSI300', 'HSI', 'NIKKEI', 'KOSPI')),
        commodities=_pick_daily(commodities, ('XAUUSD', 'XAGUSD', 'GOLD_FUT', 'WTI_FUT', 'BRENT_FUT')),
        crypto=_pick_daily(crypto_rows, ('BTC', 'ETH', 'SOL', 'BNB')),
        crypto_global=dict(
            marketCapUsd=crypto_global.get('marketCapUsd'),
            change24h=crypto_global.get('marketCapChange24h'),
            btcDominance=crypto_global.get('btcDominance'),
            ethDominance=crypto_global.get('ethDominance'),
        ) if isinstance(crypto_global, dict) else None,
        sentiment={
            k: dict(name=v['name'], score=v['score'], rating=v['ratingLabel'],
                    previousClose=v.get('previousClose'), date=v.get('quoteTime') or v.get('date'))
            for k, v in sentiment.items()
            if isinstance(v, dict) and v.get('score') is not None
        } if isinstance(sentiment, dict) else {},
        macro={
            k: dict(name=v['name'], period=v.get('period'), value=v['value'],
                    unit=v.get('unit'), change=v.get('change'), detail=v.get('detail'))
            for k, v in macro.items()
            if isinstance(v, dict) and v.get('value') is not None
        },
        oil_alert=oil_alert,
        calendar=[
            dict(title=c['title'], start=c['start'])
            for c in calendar[:5]
            if isinstance(c, dict) and c.get('title') and c.get('start')
        ],
        predictions=[
            dict(question=p['question'], probability=round(p['probability'] * 100, 1),
                 change_pp=round(p['change'] * 100, 1) if p.get('change') is not None else None)
            for p in predictions[:4]
            if isinstance(p, dict) and p.get('question') and p.get('probability') is not None
        ],
        news=[
            dict(importance=n.get('importance'), category=n.get('category'),
                 source=n.get('source'), title=n.get('title'))
            for n in news[:6]
            if isinstance(n, dict) and n.get('title')
        ],
    )

    # Anomaly signals that can trigger early refresh inside the 3-hour cooldown
    major_moves = []
    for bucket_name, bucket in (('us', context['us']), ('asia', context['asia']),
                                ('commodities', context['commodities']), ('crypto', context['crypto'])):
        for k, v in bucket.items():
            d1 = v.get('d1')
            if isinstance(d1, (int, float)) and abs(d1) >= MAJOR_MOVE_THRESHOLD:
                major_moves.append(f'{bucket_name}:{k}:{v.get("date")}')

    high_news_ids = sorted(
        str(n.get('id') or n.get('title'))
        for n in news[:6]
        if isinstance(n, dict) and n.get('importance') == 'high'
    )
    signals = dict(
        oilAlert=oil_alert,
        highNewsIds=high_news_ids,
        majorMoves=sorted(major_moves),
    )
    return context, signals


def compute_input_hash(context):
    blob = json.dumps(context, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(blob.encode('utf-8')).hexdigest()[:16]


def validate(item, now):
    if not isinstance(item, dict):
        raise ValueError('Briefing must be a dict')
    required = {
        'headline', 'sentiment', 'summary', 'highlights', 'watchpoints',
        'provider', 'providerName', 'model', 'generatedAt', 'fetched',
        'inputHash', 'status', 'disclaimer',
    }
    if not required.issubset(item):
        raise ValueError('Missing required briefing fields')
    generated = datetime.fromisoformat(item['generatedAt'])
    fetched = datetime.fromisoformat(item['fetched'])
    if generated > now + timedelta(minutes=5) or fetched > now + timedelta(minutes=5):
        raise ValueError('Future briefing timestamp')
    if now - generated > MAX_FALLBACK_AGE:
        raise ValueError('Stale briefing')
    if item['status'] not in ('ok', 'cached', 'fallback'):
        raise ValueError('Invalid status')
    if not (isinstance(item['headline'], str) and 4 <= len(item['headline'].strip()) <= 80):
        raise ValueError('Invalid headline')
    if not (isinstance(item['sentiment'], str) and 2 <= len(item['sentiment'].strip()) <= 20):
        raise ValueError('Invalid sentiment')
    if not (isinstance(item['summary'], str) and 10 <= len(item['summary'].strip()) <= 400):
        raise ValueError('Invalid summary')
    highlights = item['highlights']
    if not (isinstance(highlights, list) and 1 <= len(highlights) <= 6 and all(
        isinstance(h, dict) and isinstance(h.get('topic'), str) and h['topic'].strip()
        and isinstance(h.get('text'), str) and h['text'].strip()
        for h in highlights
    )):
        raise ValueError('Invalid highlights')
    watchpoints = item['watchpoints']
    if not (isinstance(watchpoints, list) and 1 <= len(watchpoints) <= 5 and all(
        isinstance(w, str) and w.strip() for w in watchpoints
    )):
        raise ValueError('Invalid watchpoints')
    modules = item.get('modules')
    if modules is not None:
        if not isinstance(modules, dict) or not all(
            k in MODULE_IDS and isinstance(v, str) and v.strip()
            for k, v in modules.items()
        ):
            raise ValueError('Invalid modules map')
    return item


def should_refresh(old, input_hash, signals, now, refresh_hours):
    if old is None:
        return True, 'initial'
    old_modules = old.get('modules')
    if not isinstance(old_modules, dict) or not set(MODULE_IDS).issubset(old_modules):
        return True, 'modules_backfill'
    if old.get('inputHash') == input_hash:
        return False, 'unchanged'
    generated = datetime.fromisoformat(old['generatedAt'])
    if now - generated >= timedelta(hours=refresh_hours):
        return True, 'interval'
    old_signals = old.get('signals') if isinstance(old.get('signals'), dict) else {}
    if signals.get('oilAlert') != old_signals.get('oilAlert'):
        return True, 'oil_alert_changed'
    if set(signals.get('highNewsIds') or []) - set(old_signals.get('highNewsIds') or []):
        return True, 'breaking_news'
    if set(signals.get('majorMoves') or []) - set(old_signals.get('majorMoves') or []):
        return True, 'major_move'
    return False, 'cooldown'


def default_chat_request(url, api_key, payload):
    body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    req = Request(
        url,
        data=body,
        headers={
            'Authorization': 'Bearer ' + api_key,
            'Content-Type': 'application/json',
            'User-Agent': 'daily-market-dashboard/1.0',
        },
        method='POST',
    )
    with urlopen(req, timeout=60) as response:
        return response.read().decode('utf-8-sig')


def parse_ai_response(raw):
    outer = json.loads(raw)
    choices = outer.get('choices')
    if not isinstance(choices, list) or not choices:
        raise ValueError('Missing AI choices')
    content = ((choices[0].get('message') or {}).get('content') or '').strip()
    if not content:
        raise ValueError('Empty AI content')
    cleaned = FENCE_RE.sub('', content).strip()
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError('AI output is not a JSON object')
    highlights = [
        dict(topic=clean_copy(h['topic'])[:24], text=clean_copy(h['text'])[:160])
        for h in (parsed.get('highlights') or [])
        if isinstance(h, dict) and h.get('topic') and h.get('text')
    ]
    highlights = [h for h in highlights if h['topic'] and h['text']][:5]
    watchpoints = [
        clean_copy(w)[:140]
        for w in (parsed.get('watchpoints') or [])
        if isinstance(w, str) and w.strip()
    ]
    watchpoints = [w for w in watchpoints if w][:4]
    raw_modules = parsed.get('modules') if isinstance(parsed.get('modules'), dict) else {}
    modules = {
        k: clean_copy(raw_modules[k])[:260]
        for k in MODULE_IDS
        if isinstance(raw_modules.get(k), str) and raw_modules[k].strip()
    }
    modules = {k: v for k, v in modules.items() if v}
    return dict(
        headline=clean_copy(parsed.get('headline'))[:80],
        headlineEn=str(parsed.get('headlineEn') or '').strip()[:160],
        summaryEn=str(parsed.get('summaryEn') or '').strip()[:600],
        sentiment=str(parsed.get('sentiment') or '').strip()[:20],
        summary=clean_copy(parsed.get('summary'))[:400],
        highlights=highlights,
        watchpoints=watchpoints,
        modules=modules,
    )


def load_briefing(data, now, previous=None, env=None, requester=None):
    """Generate or reuse structured AI market briefing + per-module summaries with 3h cooldown."""
    cfg = resolve_config(env)
    try:
        old = validate(previous, now)
    except (KeyError, ValueError, TypeError, OverflowError):
        old = None

    if not cfg['enabled']:
        return None

    context, signals = build_context(data)
    input_hash = compute_input_hash(context)
    need_refresh, reason = should_refresh(old, input_hash, signals, now, cfg['refreshHours'])

    if not need_refresh and old is not None:
        return dict(old, fetched=now.isoformat(), status='cached')

    endpoint = cfg['baseUrl'] + '/chat/completions'
    user_prompt = (
        f'当前北京时间：{now.strftime("%Y-%m-%d %H:%M")}\n'
        f'以下是已核实的市场快照 JSON，请按要求输出严格 JSON（包含全市场研判及全部 11 个 modules 分模块总结）：\n'
        f'{json.dumps(context, ensure_ascii=False, separators=(",", ":"))}'
    )
    payload = dict(
        model=cfg['model'],
        temperature=0.3,
        max_tokens=2400,
        response_format=dict(type='json_object'),
        messages=[
            dict(role='system', content=SYSTEM_PROMPT),
            dict(role='user', content=user_prompt),
        ],
    )
    call = requester or default_chat_request
    try:
        raw = call(endpoint, cfg['apiKey'], payload)
        parsed = parse_ai_response(raw)
        fresh = dict(
            **parsed,
            provider=cfg['provider'],
            providerName=cfg['providerName'],
            model=cfg['model'],
            generatedAt=now.isoformat(),
            fetched=now.isoformat(),
            inputHash=input_hash,
            signals=signals,
            refreshReason=reason,
            status='ok',
            disclaimer=DISCLAIMER,
        )
        return validate(fresh, now)
    except Exception as error:
        print('AI briefing', cfg['provider'], type(error).__name__, 'fallback' if old else 'skipped')
        return dict(old, fetched=now.isoformat(), status='fallback') if old else None
