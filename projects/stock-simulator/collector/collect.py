#!/usr/bin/env python3
"""Daily collector for the paper-trading simulator. No real money, no orders.

Reads public sources, adds NEW signals, refreshes prices. Signals already on file
are never edited or removed, so the git history is an honest record of each pick.
Each source runs on its own: if one fails, its error is saved and the rest carry on.
"""
import datetime as dt, io, json, re, sys, time, traceback, urllib.parse, urllib.request, zipfile
from html.parser import HTMLParser
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "data"
CONFIG = json.loads((HERE / "companies.json").read_text())
UA = "anydrew.com paper-trading simulator (personal project; github.com/antidrew/anydrew.com)"
START = "2026-09-30"          # first trading day on file
COOLDOWN = 90                 # one signal per company, per dataset, every 90 days
D = dt.date.fromisoformat


def get(url, data=None, tries=3, ua=UA):
    headers = {"User-Agent": ua, "Accept": "*/*"}
    if data is not None:
        data, headers["Content-Type"] = json.dumps(data).encode(), "application/json"
    for n in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=60) as r:
                return r.read()
        except Exception:
            if n == tries - 1:
                raise
            time.sleep(5 * (n + 1))


# ---------- insider buying ----------
class Table(HTMLParser):
    """Cell text of the first table with class "tinytable". A real parser, because the
    links hold HTML inside their attributes, which breaks simple tag stripping."""
    def __init__(self):
        super().__init__()
        self.on, self.rows, self.cell = False, [], None

    def handle_starttag(self, tag, attrs):
        if tag == "table" and "tinytable" in (dict(attrs).get("class") or "").split():
            self.on = True
        elif self.on and tag == "tr":
            self.rows.append([])
        elif self.on and tag == "td" and self.rows:
            self.rows[-1].append("")
            self.cell = True

    def handle_endtag(self, tag):
        if tag == "table":
            self.on = False
        elif tag == "td":
            self.cell = None

    def handle_data(self, data):
        if self.on and self.cell and self.rows[-1]:
            self.rows[-1][-1] += data


def parse_openinsider(page):
    table = Table()
    table.feed(page)
    num = lambda s: float(re.sub(r"[^0-9.\-]", "", s) or 0)
    rows = []
    for c in ([x.strip() for x in r] for r in table.rows):
        if len(c) >= 13 and re.fullmatch(r"\d{4}-\d\d-\d\d \d\d:\d\d:\d\d", c[1]):
            if not re.fullmatch(r"[A-Z][A-Z0-9.\-]{0,9}", c[3]):
                continue                                    # no usable ticker
            rows.append(dict(filed=c[1], trade=c[2][:10], t=c[3], name=c[4], who=c[5], px=num(c[8]), val=num(c[12])))
    if len(rows) < 5:
        raise ValueError("insider table could not be read")
    return rows


def insider_signals(rows):
    """Three or more people buying within 14 days, $200k+ in total.
    Two people with the same date and price count once: that pattern is usually an
    employee plan or a share offering, not separate decisions."""
    by = defaultdict(list)
    for r in sorted((r for r in rows if r["t"] and r["val"] >= 10_000), key=lambda r: r["filed"]):
        by[r["t"]].append(r)
    out = []
    for t, rs in by.items():
        for i, r in enumerate(rs):
            win = [x for x in rs[: i + 1] if abs((D(r["trade"]) - D(x["trade"])).days) <= 14]
            groups = defaultdict(set)
            for x in win:
                groups[(x["trade"], x["px"])].add(x["who"])
            alone = {x["who"] for x in win if len(groups[(x["trade"], x["px"])]) == 1}
            copies = {w for g in groups.values() if len(g) > 1 for w in sorted(g)[1:]}
            people = {x["who"] for x in win}
            separate = {p for p in people if p in alone or p not in copies}
            total = sum(x["val"] for x in win)
            if len(separate) >= 3 and total >= 200_000:
                per = defaultdict(float)
                for x in win:
                    per[x["who"]] += x["val"]
                out.append(insider_signal(t, r["name"], r["filed"][:10], len(separate), round(total / 1000), round(100 * max(per.values()) / total)))
                break
    return out


def insider_signal(t, name, public, n, k, share):
    money = f"${k/1000:.1f} million" if k >= 1000 else f"${k:,}k"
    return dict(id=f"insiders-{t}-{public}", src="insiders", t=t, name=tidy(name), public=public, share=share,
                why=f"{n} insiders bought {money} worth within 2 weeks. The biggest buyer was {share}% of that.")


def tidy(n):
    n = re.sub(r"[,.]? ?/?\b(Inc|Corp|Corporation|Ltd|Co|Company|Plc|N\.?V|LP|Pbc|New|De)\b\.?/?(?=$|[ ,/])", "", n, flags=re.I)
    return re.sub(r"\s+", " ", n).strip(" ,./")


def collect_insiders(today, _):
    rows = []
    for page in (1, 2, 3):
        q = dict(pl=2, fd=30, td=0, fdlyh=30, xp=1, vl=10, sic1=-1, sicl=100, sich=9999, grp=0, sortcol=0, cnt=1000, page=page)
        got = parse_openinsider(get("http://openinsider.com/screener?" + urllib.parse.urlencode(q)).decode("utf-8", "replace"))
        rows += got
        if len(got) < 1000:
            break
        time.sleep(2)
    newest = max(r["filed"][:10] for r in rows)
    if (today - D(newest)).days > 6:
        raise ValueError(f"insider data is stale (newest filing {newest})")
    return insider_signals(rows)


# ---------- Congress (House) ----------
TRADE = re.compile(r"\(([A-Z][A-Z.\-]{0,6})\)\s*\[ST\]\s*(P|S(?: \(partial\))?|E)\s*(\d\d/\d\d/\d{4})\s*(\d\d/\d\d/\d{4})\s*(\$[\d,]+)")
us = lambda s: dt.datetime.strptime(s, "%m/%d/%Y").date().isoformat()


def house_buys(text, member, filed):
    """Stock purchases in one report, ignoring trades more than 60 days old."""
    out = []
    for t, kind, traded, _, amount in TRADE.findall(re.sub(r"\s+", " ", text.replace("\x00", ""))):
        if kind == "P" and 0 <= (D(filed) - D(us(traded))).days <= 60:
            out.append([t, member, filed, us(traded)])
    return out


def congress_signals(buys):
    """Two or more different House members buying the same stock within 45 days."""
    by = defaultdict(list)
    for b in sorted(buys, key=lambda b: b[2]):
        by[b[0]].append(b)
    out = []
    for t, bs in by.items():
        for b in bs:
            who = list(dict.fromkeys(x[1] for x in bs if x[2] <= b[2] and abs((D(b[3]) - D(x[3])).days) <= 45))
            if len(who) >= 2:
                out.append(congress_signal(t, t, b[2], who))
                break
    return out


def congress_signal(t, name, public, who):
    listed = " and ".join(who) if len(who) == 2 else f"{who[0]}, {who[1]} and {len(who)-2} more"
    return dict(id=f"congress-{t}-{public}", src="congress", t=t, name=name, public=public,
                why=f"{len(who)} House members bought it: {listed}.")


def collect_congress(today, state):
    from pypdf import PdfReader
    seen, buys = set(state.setdefault("house_seen", [])), state.setdefault("house_buys", [])
    since = today - dt.timedelta(days=100)
    failed = 0
    for year in {since.year, today.year}:
        try:
            z = zipfile.ZipFile(io.BytesIO(get(f"https://disclosures-clerk.house.gov/public_disc/financial-pdfs/{year}FD.zip")))
        except Exception:
            if year == today.year and today.month == 1:   # the new year's file can appear late
                continue
            raise
        import xml.etree.ElementTree as ET
        for m in ET.fromstring(z.read(f"{year}FD.xml")).iter("Member"):
            f = lambda k: (m.findtext(k) or "").strip()
            doc = f("DocID")
            if f("FilingType") != "P" or doc in seen or not doc.startswith("2") or D(us(f("FilingDate"))) < since:
                continue                                    # ids not starting with 2 are scanned paper forms
            try:
                pdf = PdfReader(io.BytesIO(get(f"https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/{year}/{doc}.pdf")))
                text = " ".join(p.extract_text() or "" for p in pdf.pages)
                if "Periodic Transaction Report" not in re.sub(r"\s+", " ", text):
                    raise ValueError("unreadable report")
                buys += house_buys(text, f"{f('First')} {f('Last')}", us(f("FilingDate")))
                seen.add(doc)
            except Exception as e:
                failed += 1
                print("  house report", doc, "failed:", e)
            time.sleep(0.4)
    if failed > 10:
        raise ValueError(f"{failed} House reports could not be read")
    state["house_buys"] = [b for b in buys if D(b[2]) >= since]
    state["house_seen"] = sorted(seen)[-1500:]
    return congress_signals(state["house_buys"])


# ---------- lobbying and contracts: once a quarter, five fastest growers ----------
def last_quarter(today):
    q, y = (today.month - 1) // 3, today.year
    return (y, q) if q else (y - 1, 4)


def top_growth(now, before, floor, n=5):
    g = {t: now[t] / before[t] - 1 for t in now if before.get(t, 0) >= floor and now[t] > before[t]}
    return sorted(g.items(), key=lambda kv: -kv[1])[:n]


def growth_signal(src, t, name, public, period, now, before, growth):
    what = "Lobbying spending" if src == "lobbying" else "New government contract money"
    unit = lambda v: f"${v/1e9:.1f} billion" if v >= 1e9 else f"${v/1e6:.1f} million"
    return dict(id=f"{src}-{t}-{period}", src=src, t=t, name=name, public=public,
                why=f"{what} went up {growth*100:.0f}% vs last year, {unit(before)} to {unit(now)} ({period}).")


def collect_lobbying(today, state):
    y, q = last_quarter(today)
    period, due = f"Q{q} {y}", dt.date(y + (q == 4), q % 4 * 3 + 1, 21)   # reports are due on the 20th
    if today < due or state.get("lobbying_done") == period:
        return []
    now, before = {}, {}
    for t, (pattern, _) in CONFIG["lobbying"].items():
        p = dict(filing_type=f"Q{q}", registrant_name=pattern, filing_dt_posted_after=f"{y-1}-{q*3:02d}-28", page_size=25, format="json")
        for r in json.loads(get("https://lda.gov/api/v1/filings/?" + urllib.parse.urlencode(p)))["results"]:
            if r["expenses"] and r["registrant"]["name"].lower().startswith(pattern):
                (now if r["filing_year"] == y else before if r["filing_year"] == y - 1 else {})[t] = float(r["expenses"])
        time.sleep(4.5)                                    # the site allows 15 requests a minute
    if len(now) < 15:
        raise ValueError(f"only {len(now)} lobbying reports found for {period}")
    state["lobbying_done"] = period
    return [growth_signal("lobbying", t, CONFIG["lobbying"][t][1], today.isoformat(), period, now[t], before[t], g) for t, g in top_growth(now, before, 5e5)]


def collect_contracts(today, state):
    # Defense contracts are published 90 days late, so use the quarter that ended at least 92 days ago.
    y, q = last_quarter(today - dt.timedelta(days=92)) if today.month % 3 != 1 or today.day < 3 else last_quarter(today - dt.timedelta(days=89))
    period = f"Q{q} {y}"
    if state.get("contracts_done") == period:
        return []
    span = lambda yy: [{"start_date": f"{yy}-{q*3-2:02d}-01", "end_date": (dt.date(yy + (q == 4), q % 4 * 3 + 1, 1) - dt.timedelta(days=1)).isoformat()}]
    def total(name, yy):
        body = {"group": "quarter", "filters": {"time_period": span(yy), "award_type_codes": ["A", "B", "C", "D"], "recipient_search_text": [name]}}
        r = json.loads(get("https://api.usaspending.gov/api/v2/search/spending_over_time/", body))["results"]
        return sum(x.get("Contract_Obligations") or x.get("aggregated_amount") or 0 for x in r)
    now, before = {}, {}
    for t, (name, _) in CONFIG["contracts"].items():
        now[t], before[t] = total(name, y), total(name, y - 1)
        time.sleep(0.5)
    state["contracts_done"] = period
    return [growth_signal("contracts", t, CONFIG["contracts"][t][1], today.isoformat(), period, now[t], before[t], g) for t, g in top_growth(now, before, 1e8)]


# ---------- prices ----------
def yahoo(t, start):
    p1 = int(dt.datetime.combine(D(start), dt.time(), dt.timezone.utc).timestamp())
    for host in ("query1", "query2"):
        try:
            u = f"https://{host}.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(t.replace('.', '-'))}?period1={p1}&period2={int(time.time())}&interval=1d&events=split"
            r = json.loads(get(u, ua="Mozilla/5.0"))["chart"]["result"][0]
            q = r["indicators"]["quote"][0]
            off = r["meta"]["gmtoffset"]
            day = lambda s: dt.datetime.fromtimestamp(s + off, dt.timezone.utc).date().isoformat()
            return r["meta"].get("shortName") or t, {day(s): (o, c) for s, o, c in zip(r["timestamp"], q["open"], q["close"])}
        except Exception as e:
            err = e
    raise err


def refresh_prices(signals, now):
    name, spy = yahoo("SPY", START)
    ny = now.astimezone(dt.timezone(dt.timedelta(hours=-5)))
    dates = [d for d in sorted(spy) if spy[d][1] and (d < ny.date().isoformat() or ny.hour >= 17)]   # finished days only
    old = json.loads((DATA / "prices.json").read_text())
    r5 = lambda v: None if v is None else float(f"{v:.5g}")
    stocks, missing = {"SPY": dict(i0=0, o={i: r5(spy[d][0]) for i, d in enumerate(dates)}, c=[r5(spy[d][1]) for d in dates])}, []
    entries = defaultdict(list)
    for s in signals:
        i = next((i for i, d in enumerate(dates) if d > s["public"]), None)
        if i is not None:
            entries[s["t"]].append(i)
    for t, idx in entries.items():
        i0 = min(idx)
        try:
            short, px = yahoo(t, dates[i0])
            stocks[t] = dict(i0=i0, o={i: r5(px[dates[i]][0]) for i in sorted(set(idx)) if dates[i] in px}, c=[r5(px[d][1]) if d in px else None for d in dates[i0:]])
            for s in signals:
                if s["t"] == t and s["name"] == t:
                    s["name"] = tidy(short)
        except Exception as e:
            missing.append(t)
            if t in old["stocks"]:
                stocks[t] = old["stocks"][t]
            print("  price", t, "failed:", e)
        time.sleep(0.25)
    if len(missing) > max(5, len(entries) * 0.2):
        raise ValueError(f"{len(missing)} stocks had no price")
    return dict(dates=dates, stocks=stocks)


def merge(existing, new, stamp):
    """Add signals that are new; never touch the ones on file."""
    added = []
    for s in sorted(new, key=lambda s: s["public"]):
        if s["t"] in CONFIG["exclude"]:
            continue
        if any(e["src"] == s["src"] and e["t"] == s["t"] and abs((D(s["public"]) - D(e["public"])).days) < COOLDOWN for e in existing):
            continue
        if (D(stamp[:10]) - D(s["public"])).days > 10:
            continue                                        # found too late to act on: never backdate a pick
        s["recorded"] = stamp
        existing.append(s); added.append(s)
    return added


def main():
    now = dt.datetime.now(dt.timezone.utc)
    today = (now - dt.timedelta(hours=5)).date()
    book = json.loads((DATA / "signals.json").read_text())
    state = json.loads((DATA / "state.json").read_text())
    stamp = f"{today.isoformat()}T{now:%H:%M}Z"
    for key, fn in dict(insiders=collect_insiders, congress=collect_congress, lobbying=collect_lobbying, contracts=collect_contracts).items():
        try:
            added = merge(book["signals"], fn(today, state), stamp)
            book["status"][key] = dict(ok=True, checked=stamp)
            print(f"{key}: {len(added)} new", [s["t"] for s in added])
        except Exception as e:
            traceback.print_exc()
            book["status"][key] = dict(ok=False, checked=stamp, error=str(e)[:160])
    try:
        prices = refresh_prices(book["signals"], now)
        (DATA / "prices.json").write_text(json.dumps(prices, separators=(",", ":")))
        book["status"]["prices"] = dict(ok=True, checked=stamp)
    except Exception as e:
        traceback.print_exc()
        book["status"]["prices"] = dict(ok=False, checked=stamp, error=str(e)[:160])
    book["updated"] = stamp
    (DATA / "signals.json").write_text(json.dumps(book, indent=1, ensure_ascii=False))
    (DATA / "state.json").write_text(json.dumps(state, separators=(",", ":")))
    if not any(s["ok"] for s in book["status"].values()):
        sys.exit("every source failed")


if __name__ == "__main__":
    main()
