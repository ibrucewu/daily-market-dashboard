"""Read-only Polymarket Gamma event snapshots (no wallet or API key)."""
import json
import math
import re
from datetime import datetime, timedelta

GAMMA = 'https://gamma-api.polymarket.com'
ENDPOINTS = (
    GAMMA + '/events?active=true&closed=false&tag_slug=economy&limit=100&order=volume24hr&ascending=false',
    *(GAMMA + '/public-search?q=' + term + '&events_status=active&limit_per_type=12'
      for term in ('inflation', 'unemployment', 'GDP', 'Treasury%20yield')),
    GAMMA + '/public-search?q=Fed%20decision&events_status=active&limit_per_type=20',
)
LIMIT = 16
TOPICS = (
    r'\b(fed|federal reserve|FOMC)\b.*(rate|bps|cut|hike|decision|change)',
    r'\b(CPI|PCE|inflation)\b',
    r'\b(unemployment|jobs|payrolls|nonfarm)\b',
    r'\b(GDP|recession)\b',
    r'\btreasury\b.*\byield\b',
)


def topic(question):
    if not isinstance(question, str) or not 8 <= len(question) <= 400:
        return None
    for i, pattern in enumerate(TOPICS):
        if re.search(pattern, question, re.I):
            return i
    return None


def number(value):
    if type(value) not in (str, float, int) or not math.isfinite(float(value)):
        raise ValueError
    return float(value)


def array(value):
    if isinstance(value, str):
        value = json.loads(value)
    if not isinstance(value, list) or len(value) != 2:
        raise ValueError
    return value


def valid(row, now):
    try:
        if not isinstance(row, dict) or set(row) != {
            'slug', 'question', 'probability', 'change', 'end', 'fetched', 'status'
        }:
            return False
        p, change = row['probability'], row['change']
        return (row['status'] in ('ok', 'fallback')
                and re.fullmatch(r'[a-zA-Z0-9_-]{1,250}', row['slug'])
                and topic(row['question']) is not None
                and type(p) in (int, float) and 0 <= p <= 1
                and (change is None or (type(change) in (int, float) and -1 <= change <= 1))
                and now - timedelta(hours=6) <= datetime.fromisoformat(row['fetched']) <= now
                and datetime.fromisoformat(row['end']) > now)
    except (ValueError, TypeError, OverflowError):
        return False


def candidates(events, now):
    for event in events:
        if (not isinstance(event, dict) or event.get('closed') or event.get('active') is False
                or not isinstance(event.get('markets'), list)):
            continue
        for market in event['markets']:
            if (not isinstance(market, dict) or market.get('active') is not True
                    or market.get('closed') is not False or market.get('archived')
                    or market.get('acceptingOrders') is False):
                continue
            try:
                group = topic(market['question'])
                if group is None:
                    continue
                outcomes = [s.lower() for s in array(market['outcomes'])]
                prices = list(map(number, array(market['outcomePrices'])))
                if (set(outcomes) != {'yes', 'no'} or not all(0 <= p <= 1 for p in prices)
                        or abs(sum(prices) - 1) > .01):
                    continue
                # Gamma's oneDayPriceChange refers to the first outcome.
                change = market.get('oneDayPriceChange') if outcomes[0] == 'yes' else None
                row = dict(slug=event['slug'], question=market['question'],
                           probability=prices[outcomes.index('yes')],
                           change=None if change is None else number(change),
                           end=datetime.fromisoformat(market['endDate']).isoformat(),
                           fetched=now.isoformat(), status='ok')
                volume = number(market.get('volume24hr') or 0)
                if valid(row, now):
                    yield group, volume, row
            except (AttributeError, KeyError, TypeError, ValueError, OverflowError):
                continue


def load_predictions(download, now, previous):
    """Take the most traded binary question per event, favoring distinct topics."""
    found = {}
    responded = False
    for url in ENDPOINTS:
        try:
            events = json.loads(download(url))
            if isinstance(events, dict):
                events = events['events']
            if not isinstance(events, list):
                raise ValueError
            responded = True
            for group, volume, row in candidates(events, now):
                old = found.get(row['slug'])
                if not old or volume > old[1]:
                    found[row['slug']] = (group, volume, row)
        except Exception as error:
            print('Polymarket', url.split('?')[0], type(error).__name__, getattr(error, 'code', ''))
    if not responded:
        records = previous if isinstance(previous, list) else []
        return [dict(r, status='fallback') for r in records if valid(r, now)][:LIMIT]
    first, rest, seen = [], [], set()
    for group, _, row in sorted(found.values(), key=lambda item: -item[1]):
        (rest if group in seen else first).append(row)
        seen.add(group)
    # Keep up to six Fed decisions represented alongside the new macro topics.
    fed = [row for row in rest if topic(row['question']) == 0][:5]
    others = [row for row in rest if row not in fed]
    return (first + fed + others)[:LIMIT]
