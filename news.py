"""Keyless public breaking financial news (FOMC, WSCN 7x24, Sina 7x24 fallback, CNBC Economy)."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import hashlib
import html
import json
import re
import xml.etree.ElementTree as ET
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

BJ = ZoneInfo('Asia/Shanghai')
FED_RSS = 'https://www.federalreserve.gov/feeds/press_monetary.xml'
WSCN_LIVE = 'https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=global-channel&limit=100'
SINA_LIVE = 'https://zhibo.sina.com.cn/api/zhibo/feed?page=1&page_size=100&zhibo_id=152'
CNBC_ECON = 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258'

MAX_ITEMS = 400
RETENTION = timedelta(days=7)
FALLBACK_TTL = timedelta(hours=12)

CATEGORY_RULES = (
    ('央行・利率', (
        '美联储', 'fomc', '鲍威尔', '加息', '降息', '联邦基金', '缩表', '欧央行', '欧洲央行',
        '日本央行', '英国央行', '央行', 'lpr', '降准', '货币政策', '利率决议', '逆回购',
        'federal reserve', 'fed ', 'powell', 'rate hike', 'rate cut', 'interest rate',
        'monetary policy', 'central bank', 'ecb', 'boj', 'boe',
    )),
    ('宏观・通胀', (
        'cpi', 'pce', 'ppi', 'gdp', '非农', '失业率', 'pmi', '通胀', '通缩', '衰退',
        '社融', '信贷', 'm2', 'm1', '关税', '贸易', '财政', '债务上限', '进出口',
        'inflation', 'payroll', 'unemployment', 'jobs report', 'recession', 'tariff',
        'exports', 'imports', 'economy', 'economic',
    )),
    ('商品・能源', (
        '原油', 'wti', '布伦特', 'opec', '欧佩克', '黄金', '白银', '贵金属', '金价',
        '银价', '期金', '铜价', '天然气', '油价', 'crude', 'oil', 'brent', 'gold',
        'silver', 'bullion', 'commodit',
    )),
    ('市场・资产', (
        '美股', '标普', '纳斯达克', '道指', '美债', '国债收益率', '美元', '人民币',
        '日元', '汇率', '比特币', '以太坊', '加密', '半导体', '芯片', '恒生', 'a股',
        '沪指', '创业板', 's&p', 'nasdaq', 'dow ', 'treasury', 'yield', 'dollar',
        'bitcoin', 'crypto', 'semiconductor', 'stocks', 'markets', 'bond',
    )),
    ('地缘・政策', (
        '制裁', '冲突', '停火', '地缘', '中东', '红海', '白宫', '特朗普', '国会',
        'sanction', 'ceasefire', 'geopolitical', 'white house', 'trump', 'congress',
    )),
)

HIGH_IMPACT_KEYWORDS = (
    '美联储', 'fomc', '鲍威尔', '加息', '降息', '利率决议', '货币政策', '降准', 'lpr',
    '欧央行', '欧洲央行', '日本央行', '英国央行', 'cpi', 'pce', '非农', '失业率',
    'gdp', '关税', 'opec', '欧佩克', '黄金', '原油', '美债', '突袭', '突发', '重磅',
    '暴涨', '暴跌', '涨停', '跌停', '闪崩', '熔断',
    'federal reserve', 'rate hike', 'rate cut', 'powell', 'inflation', 'payroll',
    'tariff', 'opec', 'recession', 'central bank',
)

TAG_RE = re.compile(r'<[^>]+>')
SPACE_RE = re.compile(r'\s+')


def clean_text(raw):
    if not isinstance(raw, str):
        return ''
    text = TAG_RE.sub(' ', html.unescape(raw))
    return SPACE_RE.sub(' ', text).strip()


def split_cn_headline(text):
    text = clean_text(text)
    m = re.match(r'^【([^】]{4,90})】\s*(.*)$', text)
    if m:
        return m.group(1).strip(), m.group(2).strip()
    if len(text) <= 84:
        return text, ''
    cut = text.find('。', 20, 88)
    if cut != -1:
        return text[:cut + 1].strip(), text[cut + 1:].strip()
    return text[:80].rstrip('，,；; ') + '…', text


def classify(text, default_category='市场・快讯'):
    lower = text.lower()
    for category, keywords in CATEGORY_RULES:
        if any(kw in lower for kw in keywords):
            return category, True
    return default_category, False


def is_high_impact(text, base_score=1):
    if base_score >= 3:
        return True
    lower = text.lower()
    return any(kw in lower for kw in HIGH_IMPACT_KEYWORDS)


def parse_fed_rss(raw, now):
    root = ET.fromstring(raw.encode('utf-8'))
    items = []
    for node in root.findall('.//item')[:8]:
        title = clean_text(node.findtext('title') or '')
        summary = clean_text(node.findtext('description') or '')
        link = (node.findtext('link') or '').strip()
        pub_raw = (node.findtext('pubDate') or '').strip()
        if not title or not pub_raw:
            continue
        try:
            pub = parsedate_to_datetime(pub_raw)
            if pub.tzinfo is None:
                pub = pub.replace(tzinfo=timezone.utc)
            pub = pub.astimezone(timezone.utc)
        except (TypeError, ValueError):
            continue
        if pub > now + timedelta(minutes=10) or now - pub > timedelta(days=30):
            continue
        if not link.startswith('https://'):
            link = 'https://www.federalreserve.gov/newsevents/pressreleases.htm'
        items.append(dict(
            id='fed-' + str(int(pub.timestamp())),
            title=title,
            summary=summary[:180],
            category='央行・利率',
            importance='high',
            source='美联储官方 (FOMC)',
            url=link,
            published=pub.isoformat(),
            fetched=now.isoformat(),
            status='ok',
        ))
    return items[:2]


def parse_wscn(raw, now):
    payload = json.loads(raw)
    rows = (payload.get('data') or {}).get('items')
    if not isinstance(rows, list):
        raise ValueError('Missing WSCN items')
    items = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        ts = row.get('display_time')
        if ts is None:
            continue
        pub = datetime.fromtimestamp(int(ts), timezone.utc)
        if pub > now + timedelta(minutes=10) or now - pub > RETENTION:
            continue
        title = clean_text(row.get('title') or '')
        body = clean_text(row.get('content_text') or '')
        if not title and not body:
            continue
        if not title:
            title, summary = split_cn_headline(body)
        else:
            summary = body if body != title else ''
        combined = title + ' ' + summary
        score = int(row.get('score') or 1)
        category, relevant = classify(combined)
        high = is_high_impact(combined, base_score=score)
        if not relevant and not high:
            continue
        uri = str(row.get('uri') or '').strip()
        if not uri.startswith('https://'):
            uri = 'https://wallstreetcn.com/live/global'
        items.append(dict(
            id='wscn-' + str(row.get('id') or int(pub.timestamp())),
            title=title[:110],
            summary=summary[:180],
            category=category,
            importance='high' if high else 'normal',
            source='华尔街见闻 7×24',
            url=uri,
            published=pub.isoformat(),
            fetched=now.isoformat(),
            status='ok',
        ))
    return items


def parse_sina(raw, now):
    payload = json.loads(raw)
    rows = (((payload.get('result') or {}).get('data') or {}).get('feed') or {}).get('list')
    if not isinstance(rows, list):
        raise ValueError('Missing Sina live items')
    items = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        stamp = str(row.get('create_time') or '').strip()
        try:
            pub = datetime.strptime(stamp, '%Y-%m-%d %H:%M:%S').replace(tzinfo=BJ).astimezone(timezone.utc)
        except ValueError:
            continue
        if pub > now + timedelta(minutes=10) or now - pub > RETENTION:
            continue
        title, summary = split_cn_headline(row.get('rich_text') or '')
        if not title:
            continue
        combined = title + ' ' + summary
        category, relevant = classify(combined)
        high = is_high_impact(combined)
        if not relevant and not high:
            continue
        link = str(row.get('docurl') or '').strip()
        if not link.startswith('https://'):
            link = 'https://finance.sina.com.cn/7x24/'
        items.append(dict(
            id='sina-' + str(row.get('id') or int(pub.timestamp())),
            title=title[:110],
            summary=summary[:180],
            category=category,
            importance='high' if high else 'normal',
            source='新浪财经 7×24',
            url=link,
            published=pub.isoformat(),
            fetched=now.isoformat(),
            status='ok',
        ))
    return items


def parse_cnbc_rss(raw, now):
    root = ET.fromstring(raw.encode('utf-8'))
    items = []
    for node in root.findall('.//item')[:20]:
        title = clean_text(node.findtext('title') or '')
        summary = clean_text(node.findtext('description') or '')
        link = (node.findtext('link') or '').strip()
        pub_raw = (node.findtext('pubDate') or '').strip()
        if not title or not pub_raw:
            continue
        try:
            pub = parsedate_to_datetime(pub_raw)
            if pub.tzinfo is None:
                pub = pub.replace(tzinfo=timezone.utc)
            pub = pub.astimezone(timezone.utc)
        except (TypeError, ValueError):
            continue
        if pub > now + timedelta(minutes=10) or now - pub > RETENTION:
            continue
        combined = title + ' ' + summary
        category, relevant = classify(combined)
        high = is_high_impact(combined)
        if not high and not relevant:
            continue
        if not link.startswith('https://'):
            link = 'https://www.cnbc.com/economy/'
        items.append(dict(
            id='cnbc-' + hashlib.sha1((link or title).encode('utf-8')).hexdigest()[:12],
            title=title[:120],
            summary=summary[:180],
            category=category,
            importance='high' if high else 'normal',
            source='CNBC Economy',
            url=link,
            published=pub.isoformat(),
            fetched=now.isoformat(),
            status='ok',
        ))
    return items[:4]


def validate_item(item, now):
    if not isinstance(item, dict):
        return None
    required = {'id', 'title', 'summary', 'category', 'importance', 'source', 'url', 'published', 'fetched', 'status'}
    if not required.issubset(item):
        return None
    try:
        fetched = datetime.fromisoformat(item['fetched'])
        pub = datetime.fromisoformat(item['published'])
    except (TypeError, ValueError):
        return None
    if not (fetched <= now + timedelta(minutes=10)
            and now - pub <= RETENTION
            and pub <= now + timedelta(minutes=10)
            and isinstance(item['title'], str) and item['title'].strip()
            and isinstance(item['url'], str) and item['url'].startswith('https://')
            and item['importance'] in ('high', 'normal')
            and item['status'] in ('ok', 'fallback')):
        return None
    return item


# Fallback landing pages shared by unrelated items; never a dedup key.
GENERIC_URLS = {
    'https://www.federalreserve.gov/newsevents/pressreleases.htm',
    'https://wallstreetcn.com/live/global',
    'https://finance.sina.com.cn/7x24',
    'https://www.cnbc.com/economy',
}


def normalize_title(title):
    return re.sub(r'[\W_]+', '', clean_text(title or '').lower())


def normalize_url(url):
    try:
        parts = urlsplit(str(url or '').strip())
    except ValueError:
        return ''
    if parts.scheme not in ('http', 'https') or not parts.netloc:
        return ''
    return f'{parts.scheme}://{parts.netloc.lower()}{parts.path.rstrip("/")}'


def deduplicate(items):
    """Dedup by normalized title, specific URL, or id (any match wins).

    CNBC ids used to come from Python's salted hash(), so every build
    minted a fresh id and id-only dedup let the archive accumulate one
    copy per build. Title/URL keys also clean those stock duplicates.
    """
    seen_ids, seen_titles, seen_urls = set(), set(), set()
    unique = []
    for item in items:
        item_id = str(item.get('id') or '')
        title_key = normalize_title(item.get('title'))
        url_key = normalize_url(item.get('url'))
        if url_key in GENERIC_URLS:
            url_key = ''
        if ((item_id and item_id in seen_ids)
                or (title_key and title_key in seen_titles)
                or (url_key and url_key in seen_urls)):
            continue
        if item_id:
            seen_ids.add(item_id)
        if title_key:
            seen_titles.add(title_key)
        if url_key:
            seen_urls.add(url_key)
        unique.append(item)
    return unique


def load_news(download, now, previous=None):
    """Aggregate keyless market-moving breaking news with fallback on total failure."""
    def fetch_fed():
        try:
            return parse_fed_rss(download(FED_RSS), now)
        except Exception as error:
            print('News Fed', type(error).__name__)
            return []

    def fetch_cn():
        try:
            items = parse_wscn(download(WSCN_LIVE), now)
            if items:
                return items
        except Exception as error:
            print('News WSCN', type(error).__name__)
        try:
            return parse_sina(download(SINA_LIVE), now)
        except Exception as error:
            print('News Sina', type(error).__name__)
            return []

    def fetch_cnbc():
        try:
            return parse_cnbc_rss(download(CNBC_ECON), now)
        except Exception as error:
            print('News CNBC', type(error).__name__)
            return []

    with ThreadPoolExecutor(max_workers=3) as pool:
        fed_f = pool.submit(fetch_fed)
        cn_f = pool.submit(fetch_cn)
        cnbc_f = pool.submit(fetch_cnbc)
        fed_items = fed_f.result()
        cn_items = cn_f.result()
        cnbc_items = cnbc_f.result()

    # Sources only expose the latest slice, so accumulate the previous
    # snapshot's items to cover 近三天/近七天; retention caps growth at 7 days.
    archive = []
    if isinstance(previous, list):
        for item in previous:
            valid = validate_item(item, now)
            if valid:
                archive.append(dict(valid))
    fresh = fed_items + cn_items + cnbc_items
    if not fresh:
        return [dict(item, status='fallback') for item in
                deduplicate(sorted(archive, key=lambda x: x['published'], reverse=True))[:MAX_ITEMS]]
    combined = deduplicate(fresh + archive)
    combined = [x for x in combined
                if now - datetime.fromisoformat(x['published']) <= RETENTION]
    combined.sort(key=lambda x: x['published'], reverse=True)
    return combined[:MAX_ITEMS]
