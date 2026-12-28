import numpy as np, pandas as pd, backtest as b
T = pd.Timestamp
def row(who, trade, filed, px=10., val=1e5, cik="1"): return dict(cik=cik, t="X", name="X", who=who, boss=who == "a", filed=T(filed), trade=T(trade), px=px, val=val)
# three separate buyers -> one signal, on the day the third became public
d = pd.DataFrame([row("a","2020-01-02","2020-01-03"), row("b","2020-01-03","2020-01-06",11), row("c","2020-01-06","2020-01-08",12)])
s = b.signals(d, 3, 200_000); assert len(s) == 1 and s.filed[0] == T("2020-01-08") and s.boss[0]
# same date and price = one decision
d2 = pd.DataFrame([row(w,"2020-01-02","2020-01-03") for w in "abc"]); assert len(b.signals(d2, 2, 1)) == 0 and len(b.signals(d2, 1, 1)) == 1
# cooldown
d3 = pd.DataFrame([row("a","2020-01-02","2020-01-03",val=3e5), row("a","2020-02-03","2020-02-04",val=3e5), row("a","2020-05-01","2020-05-04",val=3e5)])
assert list(b.signals(d3, 1, 200_000).filed) == [T("2020-01-03"), T("2020-05-04")]
# routine
r = b.mark_routine(pd.DataFrame([row("a",f"{y}-03-05",f"{y}-03-06") for y in (2010,2011,2012,2013)])); assert list(r.routine) == [False,False,False,True]
# entry is the next open, never the filing day; result known by hand
ix = pd.bdate_range("2019-01-01","2021-12-31")
f = pd.DataFrame(dict(o=10.,c=10.,v=1e6,a=10.,raw=10.), index=ix); f.loc[f.index > "2020-01-03", ["c","a"]] = 12.; f.loc[f.index > "2020-01-03","o"] = 11.
spy = pd.DataFrame(dict(o=10.,c=10.,v=1e6,a=10.,raw=10.), index=ix)
o = b.outcome(f, dict(SPY=spy, IWM=spy), T("2020-01-03")); assert o["entry"] == T("2020-01-06") and abs(o["r90"] - (12/11-1)) < 1e-9 and o["SPY90"] == 0 and o["raw"] == 10
assert b.matches(f, T("2020-01-02"), 10.5) and not b.matches(f, T("2020-01-02"), 30)
# pure noise must not look like skill; a planted edge must be found
rng = np.random.default_rng(1)
def fake(edge):
    out = []
    for k in (1,2,3):
        for tot in (200_000,1_000_000):
            for opp in (False,True):
                n = 3000; day = pd.to_datetime(rng.choice(pd.bdate_range("2012-01-01","2026-06-01"), n))
                e = pd.DataFrame(dict(k=k,total=tot,opp=opp,filed=day,entry=day,boss=rng.random(n)<.5,down=-rng.random(n)))
                for h in b.HOLDS: e[f"r{h}"] = rng.normal(b.COST + (edge if k == 3 else 0), .2, n); e[f"SPY{h}"] = e[f"IWM{h}"] = 0.
                out.append(e)
    return b.evaluate(pd.concat(out, ignore_index=True))
z, p = fake(0), fake(.03)
print("noise: train t %.1f test t %.1f | planted: k=%d test t %.1f" % (z["chosen"]["train"]["SPY_capped"]["t"], z["chosen"]["test"]["SPY_capped"]["t"], p["chosen"]["rule"]["k"], p["chosen"]["test"]["SPY_capped"]["t"]))
assert abs(z["chosen"]["test"]["SPY_capped"]["t"]) < 3 and p["chosen"]["rule"]["k"] == 3 and p["chosen"]["test"]["SPY_capped"]["t"] > 3
print("ok")
