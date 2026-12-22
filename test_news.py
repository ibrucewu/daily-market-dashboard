import json
import unittest
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from news import load_news

BJ = ZoneInfo('Asia/Shanghai')
NOW = datetime(2026, 12, 17, 15, 0, tzinfo=BJ)


def mock_download(url):
    if 'federalreserve.gov' in url:
        return """<?xml version="1.0" encoding="utf-8"?>
        <rss version="2.0"><channel>
          <item>
            <title>Federal Reserve issues FOMC statement</title>
            <link>https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm</link>
            <description>The Committee decided to raise the target range for the federal funds rate by 25 bps.</description>
            <pubDate>Tue, 16 Dec 2026 19:00:00 GMT</pubDate>
          </item>
        </channel></rss>"""
    if 'awtmt.com' in url:
        return json.dumps({
            'code': 20000,
            'data': {
                'items': [
                    {
                        'id': 1001,
                        'display_time': int((NOW - timedelta(minutes=10)).timestamp()),
                        'score': 3,
                        'title': '美联储官员释放鹰派加息信号，美债收益率走高',
                        'content_text': '美联储官员表示若通胀反弹不排除再次加息，10年期美债收益率拉升。',
                        'uri': 'https://wallstreetcn.com/livenews/1001',
                    },
                    {
                        'id': 1002,
                        'display_time': int((NOW - timedelta(minutes=20)).timestamp()),
                        'score': 1,
                        'title': '某娱乐明星官宣新专辑发布计划',
                        'content_text': '无关娱乐资讯应被过滤。',
                        'uri': 'https://wallstreetcn.com/livenews/1002',
                    },
                ]
            }
        })
    if 'sina.com.cn' in url:
        return json.dumps({
            'result': {
                'data': {
                    'feed': {
                        'list': [{
                            'id': 2001,
                            'create_time': '2026-12-17 14:45:00',
                            'rich_text': '【现货黄金突破关键阻力位】国际金价快速拉升，白银同步走强。',
                            'docurl': 'https://finance.sina.cn/7x24/2026-12-17/detail-test.html',
                        }]
                    }
                }
            }
        })
    if 'cnbc.com' in url:
        return """<?xml version="1.0" encoding="utf-8"?>
        <rss version="2.0"><channel>
          <item>
            <title>US inflation cools slightly ahead of Fed rate decision</title>
            <link>https://www.cnbc.com/2026/12/17/us-inflation-fed.html</link>
            <description>Markets price in slower pace of central bank hikes.</description>
            <pubDate>Thu, 17 Dec 2026 05:30:00 GMT</pubDate>
          </item>
        </channel></rss>"""
    raise ValueError('Unexpected url: ' + url)


class NewsTests(unittest.TestCase):
    def test_aggregates_and_filters_market_news(self):
        items = load_news(mock_download, NOW, [])
        titles = [i['title'] for i in items]
        self.assertEqual(len(items), 3)
        self.assertTrue(any('FOMC' in t for t in titles))
        self.assertTrue(any('加息' in t for t in titles))
        self.assertTrue(any('inflation' in t for t in titles))
        self.assertFalse(any('娱乐' in t for t in titles))
        fed_item = next(i for i in items if 'FOMC' in i['title'])
        self.assertEqual(fed_item['category'], '央行・利率')
        self.assertEqual(fed_item['importance'], 'high')

    def test_sina_failover_when_wscn_down(self):
        def no_wscn(url):
            if 'awtmt.com' in url:
                raise OSError('wscn down')
            return mock_download(url)

        items = load_news(no_wscn, NOW, [])
        self.assertTrue(any(i['source'] == '新浪财经 7×24' and '黄金' in i['title'] for i in items))

    def test_total_failure_fallback(self):
        previous = load_news(mock_download, NOW, [])

        def all_down(_url):
            raise OSError('offline')

        items = load_news(all_down, NOW + timedelta(hours=1), previous)
        self.assertEqual(len(items), len(previous))
        self.assertTrue(all(i['status'] == 'fallback' for i in items))

    def test_previous_archive_accumulates_seven_days(self):
        old = dict(id='wscn-old', title='三天前的美联储加息快讯', summary='', category='央行・利率',
                   importance='high', source='华尔街见闻 7×24', url='https://wallstreetcn.com/livenews/old',
                   published=(NOW - timedelta(days=3)).isoformat(),
                   fetched=(NOW - timedelta(days=3)).isoformat(), status='ok')
        expired = dict(old, id='wscn-expired', title='八天前的过期快讯',
                       published=(NOW - timedelta(days=8)).isoformat(),
                       fetched=(NOW - timedelta(days=8)).isoformat())
        items = load_news(mock_download, NOW, [old, expired])
        titles = [i['title'] for i in items]
        self.assertIn('三天前的美联储加息快讯', titles)
        self.assertNotIn('八天前的过期快讯', titles)
