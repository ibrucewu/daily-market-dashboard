import json
import unittest
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from ai_briefing import MODULE_IDS, clean_copy, load_briefing, resolve_config

BJ = ZoneInfo('Asia/Shanghai')
NOW = datetime(2026, 12, 18, 12, 0, tzinfo=BJ)


def sample_data(sp500_d1=1.1, oil_alert='monitoring', news_id='n1'):
    return dict(
        rows=dict(
            DGS10=dict(value=4.84, date='2026-12-16', changes=[-2.0] * 9, status='ok'),
            DGS2=dict(value=4.67, date='2026-12-16', changes=[-5.0] * 9, status='ok'),
            DEXCHUS=dict(value=6.6808, date='2026-12-11', changes=[0.04] * 9, status='ok'),
        ),
        us=dict(
            SP500=dict(value=6974.08, date='2026-12-17', changes=[sp500_d1] + [1.0] * 8, status='ok'),
        ),
        asia=dict(
            SHANGHAI=dict(value=3626.22, date='2026-12-18', quoteTime='2026-12-18 11:37',
                          changes=[0.28] + [0.0] * 8, status='ok'),
        ),
        commodities=dict(
            XAUUSD=dict(value=3682.05, date='2026-12-18', changes=[0.65] + [0.0] * 8, status='ok'),
        ),
        crypto=dict(
            rows=dict(BTC=dict(value=45069.8, date='2026-12-18', changes=[1.2] + [0.0] * 8, status='ok')),
            **{'global': dict(marketCapUsd=1.7e12, marketCapChange24h=1.2, btcDominance=53.5)},
        ),
        macro=dict(
            US_CPI=dict(name='CPI 同比', period='2026-11', value=3.73, unit='%', change=0.01, detail='环比 -0.08%'),
        ),
        alerts=dict(oil=oil_alert),
        predictions=[dict(question='Fed rate hold?', probability=0.2, change=0.01)],
        news=[dict(id=news_id, importance='high', category='央行・利率', source='FOMC', title='FOMC statement')],
    )


def mock_ai_response(headline='美债回落支撑权益市场，黄金延续企稳', include_modules=True):
    payload = {
        'headline': headline,
        'sentiment': '风险偏好回暖',
        'summary': '10年期美债收益率回落2BP，美股标普500温和走强，A股上证指数盘中小幅上行，黄金现货维持高位震荡。',
        'highlights': [
            {'topic': '股债联动', 'text': '10年美债回落至4.84%，标普500日涨1.1%，估值压力边际缓和。'},
            {'topic': '亚洲与商品', 'text': '上证盘中报3626.22点（+0.28%），黄金现货报3682.05美元/盎司。'},
            {'topic': '加密与宏观', 'text': 'BTC 报45069.8 USDT，美国11月CPI同比3.73%，通胀粘性仍受关注。'},
        ],
        'watchpoints': [
            '关注美联储 FOMC 政策声明对利率路径的表述变化。',
            '原油回撤预警处于监测中，留意国际油价波动对通胀预期的影响。',
        ],
    }
    if include_modules:
        payload['modules'] = {mid: f'{mid} 模块最新快照解读：核心指标运行平稳。' for mid in MODULE_IDS}
    body = json.dumps(payload, ensure_ascii=False)
    return json.dumps({'choices': [{'message': {'content': f'```json\n{body}\n```'}}]})


class AiBriefingTests(unittest.TestCase):
    def test_disabled_without_key(self):
        called = []
        res = load_briefing(sample_data(), NOW, previous=None, env={},
                            requester=lambda *a: called.append(a))
        self.assertIsNone(res)
        self.assertEqual(called, [])

    def test_deepseek_default_and_generation(self):
        cfg = resolve_config({'DEEPSEEK_API_KEY': 'sk-test'})
        self.assertTrue(cfg['enabled'])
        self.assertEqual(cfg['provider'], 'deepseek')
        self.assertEqual(cfg['model'], 'deepseek-chat')
        self.assertEqual(cfg['baseUrl'], 'https://api.deepseek.com')
        self.assertEqual(cfg['refreshHours'], 3.0)

        captured = {}
        def fake_req(url, key, payload):
            captured['url'] = url
            captured['key'] = key
            captured['payload'] = payload
            return mock_ai_response()

        res = load_briefing(sample_data(), NOW, env={'AI_API_KEY': 'sk-ds'}, requester=fake_req)
        self.assertEqual(captured['url'], 'https://api.deepseek.com/chat/completions')
        self.assertEqual(captured['payload']['model'], 'deepseek-chat')
        self.assertEqual(res['status'], 'ok')
        self.assertEqual(res['providerName'], 'DeepSeek')
        self.assertEqual(len(res['highlights']), 3)
        self.assertEqual(set(res['modules']), set(MODULE_IDS))

    def test_backfills_modules_when_previous_missing_modules(self):
        env = {'AI_API_KEY': 'sk-ds'}
        legacy = load_briefing(sample_data(), NOW, env=env,
                               requester=lambda *a: mock_ai_response(include_modules=False))
        self.assertEqual(legacy['modules'], {})
        calls = []
        def fake_req(*_a):
            calls.append(1)
            return mock_ai_response(include_modules=True)

        upgraded = load_briefing(sample_data(), NOW + timedelta(minutes=30),
                                 previous=legacy, env=env, requester=fake_req)
        self.assertEqual(len(calls), 1)
        self.assertEqual(upgraded['refreshReason'], 'modules_backfill')
        self.assertEqual(set(upgraded['modules']), set(MODULE_IDS))

    def test_three_hour_cooldown_and_anomaly_bypass(self):
        calls = []
        def fake_req(url, key, payload):
            calls.append(1)
            return mock_ai_response(f'第{len(calls)}次解读：全球市场平稳运行')

        env = {'AI_API_KEY': 'sk-ds', 'AI_REFRESH_HOURS': '3'}
        first = load_briefing(sample_data(), NOW, env=env, requester=fake_req)
        self.assertEqual(len(calls), 1)

        # 1 hour later, minor price tick -> within 3h cooldown -> cached, 0 new calls
        second = load_briefing(sample_data(sp500_d1=1.3), NOW + timedelta(hours=1),
                               previous=first, env=env, requester=fake_req)
        self.assertEqual(len(calls), 1)
        self.assertEqual(second['status'], 'cached')
        self.assertEqual(second['generatedAt'], first['generatedAt'])

        # 1.5 hours later, new high-impact breaking news -> bypasses cooldown
        third = load_briefing(sample_data(sp500_d1=1.3, news_id='n2'), NOW + timedelta(hours=1, minutes=30),
                              previous=second, env=env, requester=fake_req)
        self.assertEqual(len(calls), 2)
        self.assertEqual(third['status'], 'ok')
        self.assertEqual(third['refreshReason'], 'breaking_news')

        # 3.1 hours later, normal data change -> refreshes on interval
        fourth = load_briefing(sample_data(sp500_d1=1.4, news_id='n2'), NOW + timedelta(hours=5),
                               previous=third, env=env, requester=fake_req)
        self.assertEqual(len(calls), 3)
        self.assertEqual(fourth['refreshReason'], 'interval')

    def test_error_falls_back_to_previous(self):
        env = {'AI_API_KEY': 'sk-ds'}
        first = load_briefing(sample_data(), NOW, env=env, requester=lambda *a: mock_ai_response())

        def broken(*_args):
            raise OSError('timeout')

        res = load_briefing(sample_data(sp500_d1=2.8), NOW + timedelta(hours=4),
                            previous=first, env=env, requester=broken)
        self.assertEqual(res['status'], 'fallback')
        self.assertEqual(res['headline'], first['headline'])

    def test_custom_provider_override(self):
        cfg = resolve_config({
            'AI_API_KEY': 'sk-qwen',
            'AI_PROVIDER': 'qwen',
            'AI_MODEL': 'qwen-turbo',
            'AI_REFRESH_HOURS': '6',
        })
        self.assertEqual(cfg['providerName'], '通义千问')
        self.assertEqual(cfg['model'], 'qwen-turbo')
        self.assertEqual(cfg['refreshHours'], 6.0)


class CleanCopyTest(unittest.TestCase):
    def test_strips_advisory_sentences(self):
        # V0.3.5: pure data description only.
        self.assertEqual(clean_copy("标普500上涨1.10%。建议逢低买入。"), "标普500上涨1.10%。")
        self.assertEqual(clean_copy("看空美元；美元指数下跌0.20%。"), "美元指数下跌0.20%。")
        self.assertEqual(clean_copy("建议加仓。"), "")
