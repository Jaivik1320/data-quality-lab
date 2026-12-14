"""crosscheck.py - independent verification of the TypeScript statistics.

The TypeScript test run writes dist/ts_values.json. This script recomputes every number with a different
implementation (numpy / scipy, or a from-scratch rewrite in matrix form) and fails if any value disagrees.
    node dist/test.js && python3 -I python/crosscheck.py
"""
import itertools
import json
import math
import sys

import numpy as np
from scipy import stats
from scipy.spatial.distance import jensenshannon

V = json.load(open("dist/ts_values.json"))
bad = 0


def check(name, ts, ref, tol=1e-6):
    global bad
    ok = abs(ts - ref) <= tol
    bad += not ok
    print(("PASS " if ok else "FAIL ") + f"{name}: ts={ts:.6f} python={ref:.6f}")


# --- Cohen: 2x2 table from the Wikipedia example, matrix form
m = np.array([[20, 5], [10, 15]], float)
po = np.trace(m) / m.sum()
pe = (m.sum(0) * m.sum(1)).sum() / m.sum() ** 2
check("Cohen kappa", V["cohen"], (po - pe) / (1 - pe))

# --- Fleiss: matrix form (different structure than the TS loops)
x = np.array(V["fleissData"], float)
N, k = x.shape
n = x[0].sum()
Pi = ((x ** 2).sum(1) - n) / (n * (n - 1))
pj = x.sum(0) / (N * n)
check("Fleiss kappa", V["fleiss"], (Pi.mean() - (pj ** 2).sum()) / (1 - (pj ** 2).sum()))

# --- Krippendorff alpha nominal: coincidence matrix built with itertools over unit pairs
data = [[np.nan if v is None else v for v in row] for row in V["krippData"]]
cats = sorted({int(v) for row in data for v in row if not math.isnan(v)})
idx = {c: i for i, c in enumerate(cats)}
o = np.zeros((len(cats), len(cats)))
for u in range(len(data[0])):
    vals = [int(r[u]) for r in data if not math.isnan(r[u])]
    if len(vals) < 2:
        continue
    for a, b in itertools.permutations(range(len(vals)), 2):
        o[idx[vals[a]], idx[vals[b]]] += 1 / (len(vals) - 1)
nc = o.sum(1)
tot = nc.sum()
de = sum(nc[i] * nc[j] for i in range(len(cats)) for j in range(len(cats)) if i != j)
do = sum(o[i, j] for i in range(len(cats)) for j in range(len(cats)) if i != j)
check("Krippendorff alpha", V["kripp"], 1 - (tot - 1) * do / de)

# --- exact intervals and distributions via scipy
check("Clopper-Pearson 0/59 upper", V["cp_0_59"], stats.beta.ppf(0.95, 1, 59), 1e-9)
check("Clopper-Pearson 3/100 upper", V["cp_up_3_100"], stats.beta.ppf(0.95, 4, 97), 1e-9)
check("Clopper-Pearson 3/100 lower", V["cp_lo_3_100"], stats.beta.ppf(0.05, 3, 98), 1e-9)
check("binomial CDF(10; 50, .3)", V["binom_10_50_03"], stats.binom.cdf(10, 50, 0.3), 1e-10)
check("hypergeometric CDF", V["hyper_cdf"], stats.hypergeom.cdf(5, 2000, 100, 200), 1e-10)

# --- sampling plan: brute force from scratch with scipy, must find the same minimal (n, c)
Nlot, D1, D2 = 2000, 20, 100
found = None
for n_ in range(1, Nlot):
    cs = [c for c in range(0, n_ + 1) if stats.hypergeom.cdf(c, Nlot, D2, n_) <= 0.10]
    if not cs:
        continue
    c = max(cs)
    if stats.hypergeom.cdf(c, Nlot, D1, n_) >= 0.95:
        found = (n_, c)
        break
check("sampling plan n", V["plan_n"], found[0], 0)
check("sampling plan c", V["plan_c"], found[1], 0)

# --- drift
ref, cur = np.array(V["psiRef"]), np.array(V["psiCur"])
edges = [np.sort(ref)[min(len(ref) - 1, int(q * len(ref)))] for q in np.arange(1, 10) / 10]
b = lambda a: np.searchsorted(edges, a, side="left")
pr = np.bincount(b(ref), minlength=10) / len(ref)
pc = np.bincount(b(cur), minlength=10) / len(cur)
pr, pc = np.maximum(pr, 1e-4), np.maximum(pc, 1e-4)
check("PSI", V["psi_shift"], float(((pc - pr) * np.log(pc / pr)).sum()), 1e-9)
check("KS statistic", V["ks_d"], stats.ks_2samp(ref, cur).statistic, 1e-9)
p = np.array([0.4, 0.25, 0.2, 0.15])
q = p * 0.3 + np.array([0.05, 0.1, 0.15, 0.7]) * 0.7
check("Jensen-Shannon divergence (bits)", V["js"], jensenshannon(p, q, base=2) ** 2, 1e-9)

print("\nALL PYTHON CROSS-CHECKS PASSED" if not bad else f"\n{bad} MISMATCHES")
sys.exit(1 if bad else 0)
