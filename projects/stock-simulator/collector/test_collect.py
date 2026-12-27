import datetime as dt, collect as c

def row(t, who, trade, px, val, filed=None):
    return dict(filed=(filed or trade) + " 10:00:00", trade=trade, t=t, name=t, who=who, px=px, val=val)

three = [row("AAA", w, "2026-11-0" + str(i + 1), 10 + i, 90_000) for i, w in enumerate("abc")]
s = c.insider_signals(three)
assert len(s) == 1 and s[0]["public"] == "2026-11-03" and s[0]["share"] == 33
assert not c.insider_signals([row("AAA", w, "2026-11-01", 10, 90_000) for w in "abcdef"]), "same date and price is a plan"
assert not c.insider_signals([row("AAA", "a", f"2026-11-0{i}", 10 + i, 90_000) for i in range(1, 7)]), "one person buying repeatedly"
assert not c.insider_signals([row("AAA", w, d, 10, 90_000) for w, d in zip("abc", ["2026-09-01", "2026-10-01", "2026-11-01"])]), "too far apart"

link = """<b> <a href="/ESOA" onmouseover="Tip('<img src=&quot;x&quot; />', DELAY, 1)" onmouseout="UnTip()">ESOA</a></b>""".replace("&quot;", "")
row1 = f'<tr><td>M</td><td><a href="x">2026-12-23 12:37:09</a></td><td>2026-12-18</td><td>{link}</td><td>Energy Services of America Corp</td><td>Reynolds Douglas V</td><td>Pres, 10%</td><td>P - Purchase</td><td>$8.21</td><td>+12,300</td><td>1,940,594</td><td>+1%</td><td>+$101,001</td></tr>'
rows = c.parse_openinsider('<table class="tinytable"><thead><tr><th>X</th></tr></thead><tbody>' + row1 * 6 + "</tbody></table>")
assert len(rows) == 6 and (rows[0]["t"], rows[0]["px"], rows[0]["val"], rows[0]["who"]) == ("ESOA", 8.21, 101001.0, "Reynolds Douglas V")
try:
    c.parse_openinsider(f'<table class="tinytable">{row1.replace("ESOA</a>", "bad ticker</a>") * 6}</table>'); assert False, "must fail loudly"
except ValueError:
    pass

# Layout copied from a real House report, with one sale, one fresh buy and one old buy.
text = ("SP AutoZone, Inc. Common Stock (AZO) [ST] S 09/22/2026 10/14/2026 $15,001 - $50,000 F S : N ew "
        "Apple Inc. - Common Stock (AAPL)\n[ST] P 09/18/2026\n10/14/2026 $1,001 - $15,000 Old Co (OLD) [ST] P 01/05/2024 10/14/2026 $1,001 - $15,000")
b = c.house_buys(text, "A", "2026-10-14")
assert [x[0] for x in b] == ["AAPL"]
assert not c.congress_signals(b)
assert c.congress_signals(b + [["AAPL", "B", "2026-10-20", "2026-10-01"]])[0]["public"] == "2026-10-20"

assert [t for t, _ in c.top_growth({"A": 300, "B": 150, "C": 90, "D": 9}, {"A": 100, "B": 100, "C": 100, "D": 1}, 50)] == ["A", "B"]
assert c.last_quarter(dt.date(2027, 1, 5)) == (2026, 4) and c.last_quarter(dt.date(2026, 10, 1)) == (2026, 3)

book = [dict(id="x", src="insiders", t="AAA", public="2026-11-03")]
assert not c.merge(book, c.insider_signals(three), "2026-11-20T03:41Z") and len(book) == 1
assert not c.merge([], c.insider_signals(three), "2026-11-20T03:41Z"), "a filing found late must not be backdated"
assert c.merge([], c.insider_signals(three), "2026-11-04T03:41Z")[0]["public"] == "2026-11-03"
assert not c.merge([], [dict(id="y", src="congress", t="ANT", public="2026-11-20")], "2026-11-20T03:41Z")

# Contracts always use a quarter that ended at least 90 days ago.
import json
seen = []
c.get = lambda url, body=None, **k: seen.append(body["filters"]["time_period"][0]["end_date"]) or b'{"results":[{"aggregated_amount":1}]}'
c.time.sleep = lambda s: None
d = dt.date(2026, 10, 1)
while d < dt.date(2027, 12, 31):
    seen.clear(); st = {}; c.collect_contracts(d, st)
    gap = (d - dt.date.fromisoformat(max(seen))).days
    assert 90 <= gap <= 186, (d, st, gap)
    d += dt.timedelta(days=1)
print("collector checks passed")
