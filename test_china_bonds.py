import unittest
from datetime import date
from china_bonds import parse

class ChinaBondsTest(unittest.TestCase):
    def test_date_rowspan_and_bp(self):
        html = '<table><tr><td rowspan="4">2026-12-18</td><td>2年</td><td>1.06</td><td>0.81</td><td>-16.69</td><td>-32.44</td></tr>'
        for term, value, change in [('5年',1.25,2.50),('10年',1.51,1.46),('30年',1.97,1.65)]:
            html += f'<tr><td>{term}</td><td>{value}</td><td>{change}</td><td>0</td><td>0</td></tr>'
        result = parse(html+'</table>', date(2026,12,22))
        self.assertEqual(result['CGB10']['price'],1.51)
        self.assertEqual(result['CGB2']['returns']['1D'],0.81)
    def test_invalid(self):
        with self.assertRaises(ValueError):
            parse('<table><tr><td>2年</td><td>1.05</td><td>0</td><td>0</td><td>0</td></tr></table>',date(2026,12,22))
