"""Upcoming US economic releases from the Bureau of Labor Statistics calendar."""
import re
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

CALENDAR = 'https://www.bls.gov/schedule/news_release/bls.ics'
TITLES = {
    'consumer price index': '美国消费者价格指数（CPI）',
    'producer price index': '美国生产者价格指数（PPI）',
    'employment situation': '美国就业形势报告（非农就业）',
    'job openings and labor turnover': '美国职位空缺与劳动力流动调查（JOLTS）',
}


def release_time(key, value):
    tz = re.search(r'(?:^|;)TZID="?([^";]+)', key, re.I)
    zone = tz.group(1).lower() if tz else ''
    if value.endswith('Z') or zone in ('utc', 'etc/utc', 'gmt'):
        tzinfo = timezone.utc
    elif zone in ('', 'america/new_york', 'us/eastern', 'us-eastern', 'eastern standard time'):
        # BLS publishes floating schedule times in US Eastern time, including DST.
        tzinfo = ZoneInfo('America/New_York')
    else:
        raise ValueError('Unsupported release timezone')
    if not re.fullmatch(r'\d{8}T\d{6}Z?', value):
        raise ValueError('Release time required')
    stamp = datetime.strptime(value.removesuffix('Z'), '%Y%m%dT%H%M%S')
    return stamp.replace(tzinfo=tzinfo).astimezone(timezone.utc)


def load_calendar(download, now):
    try:
        text = download(CALENDAR)
    except Exception as error:
        print('BLS', type(error).__name__)
        return []
    if not isinstance(text, str):
        return []
    text = re.sub(r'\r?\n[ \t]', '', text)  # Unfold multiline ICS properties.
    releases = set()
    for block in re.findall(r'BEGIN:VEVENT(.*?)END:VEVENT', text, re.S):
        fields = {}
        for line in block.splitlines():
            key, _, value = line.partition(':')
            fields[key.split(';')[0].upper()] = (key, value.strip())
        if fields.get('STATUS', ('', ''))[1].upper() == 'CANCELLED':
            continue
        summary = fields.get('SUMMARY', ('', ''))[1].lower().removeprefix('the ')
        title = next((t for prefix, t in TITLES.items() if summary.startswith(prefix)), None)
        if not title:
            continue
        try:
            start = release_time(*fields['DTSTART'])
            if start > now:
                releases.add((start, title))
        except (KeyError, TypeError, ValueError, OverflowError):
            continue
    return [dict(title=title, start=start.isoformat()) for start, title in sorted(releases)[:5]]
