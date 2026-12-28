#!/usr/bin/env python3
"""Does buying after insiders buy beat the S&P 500? Research only, no real money.

Plan, fixed before any result was seen:
 - Data: SEC insider transaction files, 2009 on. Signals count from 2012.
 - Buy at the open on the first trading day after the filing date.
 - Charge 0.5% per round trip. Skip stocks under $2 or trading under $1M a day.
 - Choose ONE rule out of the grid using signals from 2012-2018 only.
 - Report that rule once on 2020 on. 2019 is left out so holding periods can't overlap.
"""
import io, itertools, json, sys, time, urllib.parse, urllib.request, urllib.error, zipfile, datetime as dt
from collections import defaultdict, Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np, pandas as pd

OUT = Path(__file__).resolve().parent / "results"
SEC_UA = "anydrew.com paper-trading research me@anydrew.com"
COST, CAP = 0.005, 1.0            # round-trip cost; gains above +100% are capped when choosing a rule
TRAIN, TEST = ("2012-01-01", "2018-12-31"), ("2020-01-01", "2099-01-01")
HOLDS = (30, 90, 180)
SITE_RULE = dict(k=3, total=200_000, opp=False, officer=False, down=False, hold=90)


def get(url, ua=SEC_UA, tries=4):
    for n in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": ua}), timeout=90) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404 or n == tries - 1: raise
            time.sleep((20 if e.code == 429 else 4) * (n + 1))
        except Exception:
            if n == tries - 1: raise
            time.sleep(4 * (n + 1))


# ---------- filings ----------
def read_quarter(blob):
    z = zipfile.ZipFile(io.BytesIO(blob))
    t = lambda name, cols: pd.read_csv(z.open(name), sep="\t", dtype=str, usecols=lambda c: c in cols, on_bad_lines="skip")
    sub = t("SUBMISSION.tsv", {"ACCESSION_NUMBER", "FILING_DATE", "DOCUMENT_TYPE", "ISSUERCIK", "ISSUERNAME", "ISSUERTRADINGSYMBOL"})
    own = t("REPORTINGOWNER.tsv", {"ACCESSION_NUMBER", "RPTOWNERCIK", "RPTOWNER_TITLE"}).drop_duplicates("ACCESSION_NUMBER")
    tr = t("NONDERIV_TRANS.tsv", {"ACCESSION_NUMBER", "TRANS_DATE", "TRANS_CODE", "TRANS_SHARES", "TRANS_PRICEPERSHARE"})
    d = tr[tr.TRANS_CODE == "P"].merge(sub[sub.DOCUMENT_TYPE == "4"], on="ACCESSION_NUMBER").merge(own, on="ACCESSION_NUMBER")
    d["filed"] = pd.to_datetime(d.FILING_DATE, format="%d-%b-%Y", errors="coerce")
    d["trade"] = pd.to_datetime(d.TRANS_DATE, format="%d-%b-%Y", errors="coerce")
    d["px"] = pd.to_numeric(d.TRANS_PRICEPERSHARE, errors="coerce")
    d["val"] = d.px * pd.to_numeric(d.TRANS_SHARES, errors="coerce")
    d["boss"] = d.RPTOWNER_TITLE.fillna("").str.contains(r"\bCEO\b|\bCFO\b|chief exec|chief fin|principal exec|principal fin", case=False)
    d["cik"], d["t"] = d.ISSUERCIK.str.lstrip("0"), d.ISSUERTRADINGSYMBOL.fillna("").str.upper().str.strip()
    d = d.rename(columns={"RPTOWNERCIK": "who", "ISSUERNAME": "name"}).dropna(subset=["filed", "trade", "px", "val"])
    lag = (d.filed - d.trade).dt.days
    return d.loc[(d.px > 0) & (lag >= 0) & (lag <= 10), ["cik", "t", "name", "who", "boss", "filed", "trade", "px", "val"]]


def sec_file(y, q):
    """The SEC moved its folder in 2026: older quarters stayed in the first, newer ones are in the second."""
    url = "https://www.sec.gov/files/{}/data/insider-transactions-data-sets/{}q{}_form345.zip"
    try:
        return get(url.format("structureddata", y, q))
    except urllib.error.HTTPError as e:
        if e.code != 404: raise
        return get(url.format("datastandardsinnovation", y, q))


def load_filings(first=2009):
    parts, today = [], dt.date.today()
    for y in range(first, today.year + 1):
        for q in range(1, 5):
            if dt.date(y, q * 3 - 2, 1) > today: break
            try:
                parts.append(read_quarter(sec_file(y, q)))
            except urllib.error.HTTPError as e:
                print(f"{y}q{q}: HTTP {e.code}")
                if (today - dt.date(y, q * 3 - 2, 1)).days > 250: raise      # only the newest quarters may be missing
            time.sleep(0.3)
    return pd.concat(parts, ignore_index=True)


def mark_routine(d):
    """Routine: the same person bought in this same month in each of the three years before."""
    seen = set(zip(d.who, d.cik, d.trade.dt.year, d.trade.dt.month))
    d["routine"] = [all((w, c, y - i, m) in seen for i in (1, 2, 3)) for w, c, y, m in zip(d.who, d.cik, d.trade.dt.year, d.trade.dt.month)]
    return d


def signals(d, k, total, cooldown=90):
    """k separate buyers inside 14 days, `total` dollars together. Same date and price counts as one decision."""
    out = []
    for cik, g in d.sort_values("filed").groupby("cik", sort=False):
        rows = list(g[["filed", "trade", "px", "val", "who", "boss", "t"]].itertuples(index=False, name=None))
        last, i = None, 0
        while i < len(rows):
            filed = rows[i][0]
            j = i
            while j < len(rows) and rows[j][0] == filed: j += 1             # everything public that day
            if last is None or (filed - last).days >= cooldown:
                for ref in {r[1] for r in rows[i:j]}:
                    win = []
                    for r in reversed(rows[:j]):
                        if (filed - r[0]).days > 40: break
                        if abs((ref - r[1]).days) <= 14: win.append(r)
                    if sum(r[3] for r in win) < total: continue
                    groups = defaultdict(set)
                    for r in win: groups[(r[1], r[2])].add(r[4])
                    copies = {w for s in groups.values() for w in sorted(s)[1:]}
                    alone = {w for s in groups.values() if len(s) == 1 for w in s}
                    if len({r[4] for r in win} - (copies - alone)) >= k:
                        out.append(dict(cik=cik, t=rows[j-1][6], filed=filed, px=win[0][2], trade=win[0][1], boss=any(r[5] for r in win)))
                        last = filed
                        break
            i = j
    return pd.DataFrame(out)


# ---------- prices ----------
def yahoo(t):
    for host in ("query1", "query2"):
        try:
            u = f"https://{host}.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(t.replace('.', '-').replace('/', '-'))}?period1=1262304000&period2={int(time.time())}&interval=1d&events=split"
            r = json.loads(get(u, ua="Mozilla/5.0"))["chart"]["result"][0]
            q, off = r["indicators"]["quote"][0], r["meta"]["gmtoffset"]
            f = pd.DataFrame(dict(o=q["open"], c=q["close"], v=q["volume"], a=r["indicators"]["adjclose"][0]["adjclose"]),
                             index=pd.to_datetime(np.array(r["timestamp"]) + off, unit="s").normalize()).astype(float)
            f = f[~f.index.duplicated()].dropna(subset=["o", "c", "a"])
            f = f[(f.c > 0) & (f.o > 0)]
            f["raw"] = f.c                                                 # undo later splits, to compare with the filing
            for s in r.get("events", {}).get("splits", {}).values():
                f.loc[f.index < pd.to_datetime(s["date"] + off, unit="s").normalize(), "raw"] *= s["numerator"] / s["denominator"]
            return f if len(f) > 30 else None
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception:
            pass
    return "error"


def matches(f, trade, px):
    """The filing's price must be near the market price that day, or this is another company's ticker."""
    i = f.index.searchsorted(trade, side="right") - 1
    return i >= 0 and (trade - f.index[i]).days <= 5 and 0.7 <= px / f.raw.iloc[i] <= 1.4


def outcome(f, bench, filed):
    """Entry facts and result for each holding period."""
    i = f.index.searchsorted(filed, side="right")
    if i < 21 or i >= len(f) or (f.index[i] - filed).days > 7: return None
    prev = f.iloc[max(0, i - 252):i]
    day, end = f.index[i], bench["SPY"].index[-1]
    r = dict(entry=day, raw=prev.raw.iloc[-1], dollars=(prev.c * prev.v).tail(20).median(), down=prev.c.iloc[-1] / prev.c.max() - 1)
    def gain(x, a, b):
        ia, ib = x.index.searchsorted(a), min(x.index.searchsorted(b), len(x) - 1)
        return x.a.iloc[ib] / (x.o.iloc[ia] * x.a.iloc[ia] / x.c.iloc[ia]) - 1
    for h in HOLDS:
        out = day + pd.Timedelta(days=h)
        if out > end: continue
        r[f"r{h}"] = gain(f, day, out)                                     # a delisted stock is sold at its last price
        for b, x in bench.items(): r[f"{b}{h}"] = gain(x, day, out)
    return r


# ---------- scoring ----------
def stats(x, dates):
    """Mean with a t-value that treats each calendar quarter as one group, since picks in a quarter move together."""
    n = len(x)
    if n < 30: return dict(n=n)
    m, q = x.mean(), dates.dt.to_period("Q")
    s = (x - m).groupby(q.values).sum()
    G = len(s)
    se = np.sqrt((s ** 2).sum() * G / max(G - 1, 1)) / n
    return dict(n=n, mean=m, median=x.median(), win=(x > 0).mean(), t=m / se if se else 0.0)


def pick(ev, rule, span):
    e = ev[(ev.k == rule["k"]) & (ev.total == rule["total"]) & (ev.opp == rule["opp"])]
    e = e[(e.filed >= span[0]) & (e.filed <= span[1]) & e[f"r{rule['hold']}"].notna()]
    if rule["officer"]: e = e[e.boss]
    if rule["down"]: e = e[e.down <= -0.30]
    return e


def score(ev, rule, span):
    e, h = pick(ev, rule, span), rule["hold"]
    r = {}
    for b in ("SPY", "IWM"):
        x = e[f"r{h}"] - COST - e[f"{b}{h}"]
        r[b] = stats(x, e.entry)
        r[b + "_capped"] = stats(x.clip(upper=CAP), e.entry)
    return r


def evaluate(ev):
    grid = [dict(k=k, total=t, opp=o, officer=b, down=d, hold=h) for k, t, o, b, d, h in
            itertools.product((1, 2, 3), (200_000, 1_000_000), (False, True), (False, True), (False, True), HOLDS)]
    rows = [dict(rule=g, train=score(ev, g, TRAIN), test=score(ev, g, TEST)) for g in grid]
    ok = [r for r in rows if r["train"]["SPY"]["n"] >= 200]
    best = max(ok, key=lambda r: r["train"]["SPY_capped"]["t"])
    both = [r for r in ok if "t" in r["test"]["SPY_capped"]]
    corr = float(pd.Series([r["train"]["SPY_capped"]["t"] for r in both]).corr(pd.Series([r["test"]["SPY_capped"]["t"] for r in both]), method="spearman"))
    return dict(chosen=best, site=next(r for r in rows if r["rule"] == SITE_RULE), rules_tried=len(ok), rank_corr=corr, all=rows)


def main():
    OUT.mkdir(exist_ok=True)
    d = mark_routine(load_filings())
    print("purchase rows", len(d), "newest", d.filed.max().date())
    big = d[d.val >= 10_000]
    evs = []
    for k, total, opp in itertools.product((1, 2, 3), (200_000, 1_000_000), (False, True)):
        s = signals(big[~big.routine] if opp else big, k, total)
        s = s[s.filed >= TRAIN[0]].assign(k=k, total=total, opp=opp)
        print(k, total, opp, len(s)); evs.append(s)
    ev = pd.concat(evs, ignore_index=True)
    current = {str(v["cik_str"]): v["ticker"] for v in json.loads(get("https://www.sec.gov/files/company_tickers.json")).values()}
    want = {c: list(dict.fromkeys(x for x in [current.get(c), *g.t.unique()[::-1]] if x and x not in ("NONE", "N/A", "NA"))) for c, g in ev.groupby("cik")}
    names = sorted({t for v in want.values() for t in v})
    print("companies", len(want), "tickers", len(names))
    bench = {b: yahoo(b) for b in ("SPY", "IWM")}
    with ThreadPoolExecutor(4) as p: px = dict(zip(names, p.map(yahoo, names)))
    errors = [t for t in names if isinstance(px[t], str)]
    print("price errors", len(errors), "not found", sum(px[t] is None for t in names))
    if len(errors) > 0.03 * len(names): sys.exit("too many price downloads failed")
    why, res = [], []
    for e in ev.itertuples():
        f = next((px[t] for t in want[e.cik] if isinstance(px[t], pd.DataFrame) and matches(px[t], e.trade, e.px)), None)
        o = outcome(f, bench, e.filed) if f is not None else None
        why.append("no price" if f is None else "no entry" if o is None else "ok" if o["raw"] >= 2 and o["dollars"] >= 1e6 else "too small")
        res.append(o or {})
    full = pd.concat([ev, pd.DataFrame(res)], axis=1).assign(status=why)
    full.drop(columns=["px"]).to_csv(OUT / "events.csv.gz", index=False, float_format="%.5g")
    cover = {f"{y}": dict(Counter(g.status)) for y, g in full[(full.k == 3) & (full.total == 200_000) & ~full.opp].groupby(full.filed.dt.year)}
    r = evaluate(full[full.status == "ok"])
    r["coverage_site_rule"], r["newest_filing"] = cover, str(d.filed.max().date())
    (OUT / "summary.json").write_text(json.dumps(r, indent=1, default=float))
    print(json.dumps({k: r[k] for k in ("chosen", "site", "rules_tried", "rank_corr", "coverage_site_rule")}, indent=1, default=float))


if __name__ == "__main__":
    main()
