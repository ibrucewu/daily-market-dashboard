"""Public Ministry of Finance government bond yield curve (percent and BP)."""
from datetime import date, timedelta
from html.parser import HTMLParser

URL = "https://yield.chinabond.com.cn/cbweb-czb-web/czb/moreInfo?locale=cn_ZH&nameType=1"
TERMS = {"2年": "CGB2", "5年": "CGB5", "10年": "CGB10", "30年": "CGB30"}


class TableRows(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows, self.row, self.cell = [], None, None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        elif tag == "td" and self.row is not None:
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag == "td" and self.cell is not None:
            self.row.append("".join(self.cell).strip())
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None


def parse(html, today):
    parser = TableRows()
    parser.feed(html)
    groups = {}
    stamp = None
    for cells in parser.rows:
        if cells:
            try:
                stamp_candidate = date.fromisoformat(cells[0].replace("/", "-"))
            except ValueError:
                pass
            else:
                stamp = stamp_candidate
        if stamp is None or not 0 <= (today - stamp).days <= 21:
            continue
        for i, term in enumerate(cells):
            if term not in TERMS or len(cells) - i != 5:
                continue
            try:
                value, change = float(cells[i+1]), float(cells[i+2])
            except ValueError:
                continue
            if not -5 < value < 20 or not -1000 < change < 1000:
                continue
            groups.setdefault(stamp, {})[TERMS[term]] = dict(
                price=value, unit="%", changePercent=None, returns={"1D": change},
                asOf=stamp.isoformat(), dataStatus="ok",
                source="财政部-中国国债收益率曲线", sourceUrl=URL)
    if not groups:
        raise ValueError("No dated government bond quotes")
    newest = groups[max(groups)]
    if set(newest) != set(TERMS.values()):
        raise ValueError("Incomplete government bond curve")
    return newest


def load(fetch, now):
    try:
        return parse(fetch(URL), now.date())
    except Exception as exc:
        print("China government bonds unavailable:", type(exc).__name__)
        return {}
