"""Trading-calendar basis for brief holiday display.

Holiday/early-close dates follow each exchange's published 2026 calendar
(NYSE, Xetra/Deutsche Börse, HKEX circular CT/075/25, SSE, JPX, KRX, TWSE),
checked 2026-12-24, plus 2027-01-01 New Year. Coverage: calendar year
2026 (all listed markets) + 2027-01-01; outside coverage only the weekend
rule applies and no holiday is ever inferred. China follows the SSE
statutory-break schedule: A-shares stay closed on Sat/Sun even when a
weekend is a statutory makeup workday (调休上班日不交易). Dates are exchange-local
calendar dates; the brief evaluates them against the Beijing date, which
matches the proposal's same-day summary line. Missing data is never
inferred as a holiday here: only listed dates count.
"""
from datetime import date, timedelta

LABELS = {"US": "美股", "EU": "欧股", "HK": "港股", "CN": "A股",
          "JP": "日股", "KR": "韩股", "TW": "台股"}
# Summary-line order (proposal wording): closed group, open group, BTC.
SUMMARY_MARKETS = ("US", "EU", "HK", "CN", "JP")


def _range(start, end, name):
    d, out = date.fromisoformat(start), {}
    while d <= date.fromisoformat(end):
        out[d.isoformat()] = name
        d += timedelta(days=1)
    return out


HOLIDAYS = {
    "US": {  # NYSE 2026
        "2026-01-01": "元旦", "2026-01-19": "马丁·路德·金日",
        "2026-02-16": "华盛顿诞辰", "2026-04-03": "耶稣受难日",
        "2026-05-25": "阵亡将士纪念日", "2026-06-19": "六月节",
        "2026-07-03": "独立日（补休）", "2026-09-07": "劳动节",
        "2026-11-26": "感恩节", "2026-12-25": "圣诞节",
        "2027-01-01": "元旦",
    },
    "EU": {  # Xetra 2026 (DAX / STOXX 50 reference venue)
        "2026-01-01": "元旦", "2026-04-03": "耶稣受难日",
        "2026-04-06": "复活节星期一", "2026-05-01": "劳动节",
        "2026-12-24": "圣诞夜", "2026-12-25": "圣诞节",
        "2026-12-31": "除夕", "2027-01-01": "元旦",
    },
    "HK": {  # HKEX securities market 2026
        "2026-01-01": "元旦", "2026-02-17": "农历年初一",
        "2026-02-18": "农历年初二", "2026-02-19": "农历年初三",
        "2026-04-03": "耶稣受难日", "2026-04-06": "复活节星期一",
        "2026-04-07": "清明节翌日", "2026-05-01": "劳动节",
        "2026-05-25": "佛诞翌日", "2026-06-19": "端午节",
        "2026-07-01": "香港特区成立纪念日", "2026-10-01": "国庆日",
        "2026-10-19": "重阳节翌日", "2026-12-25": "圣诞节",
        "2027-01-01": "元旦",
    },
    "CN": {  # SSE 2026 statutory breaks
        **_range("2026-01-01", "2026-01-03", "元旦"),
        **_range("2026-02-15", "2026-02-23", "春节"),
        **_range("2026-04-04", "2026-04-06", "清明节"),
        **_range("2026-05-01", "2026-05-05", "劳动节"),
        **_range("2026-06-19", "2026-06-21", "端午节"),
        **_range("2026-09-25", "2026-09-27", "中秋节"),
        **_range("2026-10-01", "2026-10-07", "国庆节"),
        "2027-01-01": "元旦",
    },
    "JP": {  # JPX cash equities 2026
        "2026-01-01": "元旦", "2026-01-02": "年初休市",
        "2026-01-12": "成人之日", "2026-02-11": "建国纪念日",
        "2026-02-23": "天皇诞辰", "2026-03-20": "春分日",
        "2026-04-29": "昭和之日", "2026-05-04": "绿之日",
        "2026-05-05": "儿童之日", "2026-05-06": "补休",
        "2026-07-20": "海之日", "2026-08-11": "山之日",
        "2026-09-21": "敬老之日", "2026-09-22": "国民休日",
        "2026-09-23": "秋分日", "2026-10-12": "体育之日",
        "2026-11-03": "文化之日", "2026-11-23": "勤劳感谢之日",
        "2026-12-31": "年末休市", "2027-01-01": "元旦",
    },
    "KR": {"2026-12-25": "圣诞节", "2026-12-31": "年末休市",
           "2027-01-01": "元旦"},
    "TW": {"2026-12-25": "行宪纪念日", "2027-01-01": "元旦"},
}

# market -> date -> (local close time label, note)
EARLY_CLOSE = {
    "US": {"2026-11-27": ("13:00 ET", "感恩节翌日"),
           "2026-12-24": ("13:00 ET", "圣诞夜")},
    "HK": {"2026-02-16": ("12:00 HKT", "农历新年除夕"),
           "2026-12-24": ("12:00 HKT", "圣诞夜"),
           "2026-12-31": ("12:00 HKT", "除夕")},
}


def market_status(market, day):
    """Return dict(status, holiday, earlyClose) for a date (date or ISO str).

    status: closed (listed holiday) / early / weekend / open.
    Unknown markets are open: no calendar basis, never label 休市.
    """
    iso = day.isoformat() if isinstance(day, date) else str(day)[:10]
    if not ("2026-01-01" <= iso <= "2027-01-01"):
        d = date.fromisoformat(iso)
        return dict(status="weekend" if d.weekday() >= 5 else "unknown",
                    holiday=None, earlyClose=None)
    holiday = HOLIDAYS.get(market, {}).get(iso)
    if holiday:
        return dict(status="closed", holiday=holiday, earlyClose=None)
    early = EARLY_CLOSE.get(market, {}).get(iso)
    if early:
        return dict(status="early", holiday=None,
                    earlyClose=dict(time=early[0], note=early[1]))
    d = date.fromisoformat(iso)
    if d.weekday() >= 5:
        return dict(status="weekend", holiday=None, earlyClose=None)
    return dict(status="open", holiday=None, earlyClose=None)


def previous_trading_day(market, day):
    d = (day if isinstance(day, date) else date.fromisoformat(str(day)[:10]))
    d -= timedelta(days=1)
    while market_status(market, d)["status"] in ("closed", "weekend"):
        d -= timedelta(days=1)
    return d


def summary(day):
    """One restrained status line, or None on an ordinary trading day.

    Weekends stay silent (normal closure, not a holiday display).
    """
    iso = day.isoformat() if isinstance(day, date) else str(day)[:10]
    if date.fromisoformat(iso).weekday() >= 5:
        return "周末休市 · BTC 全天交易"
    states = {m: market_status(m, iso) for m in SUMMARY_MARKETS}
    closed = [LABELS[m] for m in SUMMARY_MARKETS if states[m]["status"] == "closed"]
    early = [f"{LABELS[m]}提前收盘（{states[m]['earlyClose']['time']}）"
             for m in SUMMARY_MARKETS if states[m]["status"] == "early"]
    opened = [LABELS[m] for m in SUMMARY_MARKETS if states[m]["status"] == "open"]
    if not closed and not early:
        return None
    parts = []
    if closed:
        parts.append(" / ".join(closed) + "休市")
    parts.extend(early)
    if opened:
        parts.append(" / ".join(opened) + "正常交易")
    parts.append("BTC 全天交易")
    return " · ".join(parts)


def calendar_facts(day):
    iso = day.isoformat() if isinstance(day, date) else str(day)[:10]
    markets = {}
    for m in LABELS:
        st = market_status(m, iso)
        markets[m] = dict(label=LABELS[m], **st,
                          previousTradingDay=previous_trading_day(m, iso).isoformat())
    all_closed = all(markets[m]["status"] in ("closed", "weekend")
                     for m in SUMMARY_MARKETS)
    nxt = None
    if all_closed:
        cand = date.fromisoformat(iso) + timedelta(days=1)
        while any(market_status(m, cand)["status"] in ("closed", "weekend")
                  for m in SUMMARY_MARKETS):
            cand += timedelta(days=1)
        nxt = cand.isoformat()
    return dict(date=iso, summary=summary(iso), markets=markets,
                allClosed=all_closed, nextTradingDay=nxt)
