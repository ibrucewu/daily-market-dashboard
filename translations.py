"""Translate public feed headlines, reusing translations from the last snapshot."""
import json
import re

from ai_briefing import default_chat_request, resolve_config


def localize(data, previous):
    groups = [('news', 'title'), ('predictions', 'question')]
    cache = {row[field]: row['titleZh'] for group, field in groups
             for row in previous.get(group, []) if row.get('titleZh') and row.get(field)}
    titles = list(dict.fromkeys(row[field] for group, field in groups for row in data.get(group, [])
                                if row.get(field) and row[field] not in cache
                                and not re.search(r'[\u4e00-\u9fff]', row[field])))
    cfg = resolve_config()
    if cfg['enabled']:
        for start in range(0, len(titles), 35):
            batch = titles[start:start + 35]
            payload = dict(model=cfg['model'], messages=[
                dict(role='system', content='将输入数组中的财经标题逐条翻译成简体中文。保留数字、单位、日期、疑问和条件。只返回相同顺序的 JSON 字符串数组。'),
                dict(role='user', content=json.dumps(batch, ensure_ascii=False))])
            try:
                raw = default_chat_request(cfg['baseUrl'] + '/chat/completions', cfg['apiKey'], payload)
                result = json.loads(raw)['choices'][0]['message']['content'].strip()
                translated = json.loads(re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$', '', result))
                if isinstance(translated, list) and len(translated) == len(batch):
                    cache.update((title, value.strip()) for title, value in zip(batch, translated)
                                 if isinstance(value, str) and re.search(r'[\u4e00-\u9fff]', value))
            except (OSError, ValueError, KeyError, TypeError, IndexError):
                print('Headline translation unavailable for batch', start)
    for group, field in groups:
        for row in data.get(group, []):
            if row.get(field) in cache:
                row['titleZh'] = cache[row[field]]
