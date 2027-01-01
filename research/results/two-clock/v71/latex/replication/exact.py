#!/usr/bin/env python3
"""Two Clocks, One Float 7.0. Exact checks, standard library only.   python3 exact.py [--write]
Brute-force expectations use the sixteen joint outcomes; formulas are those printed in the paper."""
from fractions import Fraction as F
from functools import lru_cache
from itertools import product
from math import comb, sqrt, pi, log
from pathlib import Path
import csv, random, sys
if not __debug__: raise SystemExit("run without -O")
HERE, WRITE, H = Path(__file__).resolve().parent, "--write" in sys.argv, F(1, 2)
O = [(1, 1), (1, 0), (0, 1), (0, 0)]                     # (beneficiary early, cash early)
pos = lambda z: max(z, F(0))
law = lambda u: dict(zip(O, (u, H - u, H - u, u)))
TAB = {}

def second(J, x, y, K, Hh):
    return sum(q * min(Hh - x - y + x*A[0] + y*B[0], K - x - y + x*A[1] + y*B[1], Hh) for (A, B), q in J.items())

def g(sg, e, c):
    if sg >= H: return F(0)
    return e * (H - sg) if 3 * sg >= 1 else (e * sg + pos(e - c) * (1 - 3 * sg)) / 2

# ---- Proposition 1: arbitrary joint law at balance
random.seed(1000)
def simplex(k, N=60):
    c = [0] + sorted(random.randint(0, N) for _ in range(k - 1)) + [N]
    return [F(c[i + 1] - c[i], N) for i in range(k)]
for _ in range(400):
    w = simplex(16); J = {(A, B): w[4*i + j] for i, A in enumerate(O) for j, B in enumerate(O)}
    a = sum(J[(1, 1), B] for B in O); b = sum(J[A, (1, 1)] for A in O); c = J[(1, 0), (0, 1)] + J[(0, 1), (1, 0)]
    n = random.randint(2, 8)
    for x in range(n + 1): assert second(J, x, n - x, n, n) == a*x + b*(n - x) + c*min(x, n - x)

# ---- Theorem 1: any sign-symmetric coupling, any float, any belief
def coupling(a, b):
    al = H - a
    while True:
        h, p = F(random.randint(0, 40), 40) * al, F(random.randint(0, 40), 40) * al
        r = al - h - p; rd = r + a - b; t = 1 - 2*(p + h) - 2*r - 2*rd
        if r >= 0 and t >= 0: break
    sign = {(1, 1): p, (-1, -1): p, (1, -1): h, (-1, 1): h, (1, 0): r, (-1, 0): r, (0, 1): rd, (0, -1): rd, (0, 0): t}
    out = {1: [(1, 0)], -1: [(0, 1)], 0: [(1, 1), (0, 0)]}; J = {}
    for (i, j), q in sign.items():
        for A in out[i]:
            for B in out[j]: J[A, B] = J.get((A, B), F(0)) + q / len(out[i]) / len(out[j])
    return J, 2 * h, p
cases = 0
for _ in range(250):
    i = random.randint(2, 19); j = random.randint(1, i - 1); a, b = F(i, 40), F(j, 40)
    J, c, p = coupling(a, b); d, hh = a - b, 24; kap = 1 - a - b - c - p
    for K in range(8, 50, 4):
        m, s = min(K, hh), abs(K - hh); V = [m + second(J, x, m - x, K, hh) for x in range(m + 1)]
        VU = F(3*m, 2) - p*pos(F(m - s)) - (kap - p)*pos(F(m, 2) - s)
        for q in (H, F(3, 5), F(4, 5), F(1)):
            val = [q*V[x] + (1 - q)*V[m - x] for x in range(m + 1)]; e = d*(2*q - 1)
            assert val[m // 2] == VU and max(val) == VU + m*g(F(s, m), e, c)
            y = F(m, 2) if 2*s >= m or e == 0 else F(m - s, 2) if 3*s < m and e < c else F(s)
            assert val[m - int(y)] == max(val); cases += 1
    if d > c:                                            # Theorem 2
        k = (d - c) / (2*kap); assert 0 < k <= H
        assert F(3, 2) - p*(1 - k) - (kap - p)*pos(H - k) == 1 + a
print("Theorems 1 and 2: exact on", cases, "cases")

# ---- independent 40/10 and 30/20: funding, inversion
def setup(a, b): return a - b, 2*(H - a)*(H - b), (H - a)*(H - b)
def VU(K, a, b):
    d, c, p = setup(a, b); m, s, kap = min(K, F(1)), abs(K - 1), 1 - a - b - c - p
    return F(3, 2)*m - p*pos(m - s) - (kap - p)*pos(m/2 - s)
def V(K, a, b, conf):                                    # conf: {|2P-1|: prob}
    d, c, _ = setup(a, b); m, s = min(K, F(1)), abs(K - 1)
    return VU(K, a, b) + (m*sum(w*g(s/m, d*z, c) for z, w in conf.items()) if K else 0)
KNOT = [F(0), F(1, 2), F(2, 3), F(3, 4), F(1), F(4, 3), F(3, 2), F(2)]
def cash(Q, a, b, conf):                                 # V is linear in K between knots
    for lo, hi in zip(KNOT, KNOT[1:]):
        u, v = V(lo, a, b, conf), V(hi, a, b, conf)
        assert V((lo + hi)/2, a, b, conf) == (u + v)/2 and v >= u
        if v >= Q: return lo + (hi - lo)*(Q - u)/(v - u)
NONE, FULL = {F(0): F(1)}, {F(1): F(1)}
S, C = (F(2, 5), F(1, 10)), (F(3, 10), F(1, 5))
assert [V(k, *S, NONE) for k in KNOT] == [0, F(3,4), F(74,75), F(17,16), F(129,100), F(17,12), F(37,25), F(3,2)]
assert [V(k, *S, FULL) for k in KNOT] == [0, F(3,4), F(74,75), F(11,10), F(7,5), F(22,15), F(37,25), F(3,2)]
Qs = sorted({V(k, *S, z) for k in KNOT[1:] for z in (NONE, FULL)})
sv = {Q: (cash(Q, *S, NONE) - cash(Q, *S, FULL), 1 - cash(Q, *S, FULL)/cash(Q, *S, NONE)) for Q in Qs}
assert max(v[0] for v in sv.values()) == sv[F(7,5)][0] == F(11,38) and max(v[1] for v in sv.values()) == sv[F(7,5)][1] == F(11,49)
assert cash(F(129,100), *S, FULL) == F(109,120) and cash(F(43,30), *C, NONE) - cash(F(43,30), *C, FULL) == F(5,96)

# ---- Theorem 3: records
def record(lam, h, both=False, start=H):                 # law of posterior for today's assignment
    one = [(F(4,5), F(1,5)), (F(1,5), F(4,5))]
    sig = [(u*z, v*w) for u, v in one for z, w in one] if both else one
    D = {start: F(1)}
    for _ in range(h):
        N = {}
        for q, w in D.items():
            for u, v in sig:
                z = q*u + (1 - q)*v; r = lam + (1 - 2*lam)*q*u/z; N[r] = N.get(r, F(0)) + w*z
        D = N
    conf = {}
    for q, w in D.items(): conf[abs(2*q - 1)] = conf.get(abs(2*q - 1), F(0)) + w
    return conf
def closed(conf):                                        # equation for the cash requirement at H(1+a)
    d, c, p = setup(*S); kap = 1 - sum(S) - c - p
    D1, E1 = sum(w*d*z for z, w in conf.items()), sum(w*pos(d*z - c) for z, w in conf.items())
    return 1 + (d - c - E1)/(2*kap + D1 - 3*E1)
Q = F(7, 5); rows = []
for lam in (F(0), F(1,20), F(1,10), F(1,5), F(2,5)):
    r = [cash(Q, *S, record(lam, h)) for h in (0, 1, 2, 4, 8)]
    for h, v in zip((0, 1, 2, 4, 8), r): assert v == closed(record(lam, h))
    if lam:                                              # bracket unlimited history: truncate, or reveal the state 12 events ago
        hi, lo = cash(Q, *S, record(lam, 12)), cash(Q, *S, record(lam, 12, start=1 - lam))
        assert lo <= hi; unl = "%.2f" % (100*hi); gap = float(100*(hi - lo))
    else: unl, gap = "100.00", 0.
    rows.append(["%g" % float(lam)] + ["%.2f" % (100*float(v)) for v in r[1:]] + [unl if gap < .01 else unl[:-1]])
    print("switch", float(lam), rows[-1][1:], "bracket width %.4f" % gap)
TAB["record"] = [["lam", "h1", "h2", "h4", "h8", "unlimited"]] + rows
assert cash(Q, *S, record(F(0), 1)) == F(19, 16)
for lam in (F(1,20), F(1,5), F(7,20), F(2,5), F(9,20)):  # parts (a) to (d)
    d, c, _ = setup(*S); L = log((1 - lam)/lam)
    for sg in (F(0), F(1,10), F(1,4), F(1,3), F(2,5), F(9,20)):
        seq = [sum(w*g(sg, d*z, c) for z, w in record(lam, h).items()) for h in range(10)]
        top = sum(w*g(sg, d*z, c) for z, w in record(lam, 10, start=1 - lam).items())
        assert all(x <= y for x, y in zip(seq, seq[1:])) and top <= g(sg, d*(1 - 2*lam), c)
        assert sg == 0 or seq[1] > 0
        for h in range(10): assert top - seq[h] <= float((H - sg)*d)*L*float(1 - 2*lam)**h/2 + 1e-12
        if 3*sg >= 1:
            z = record(lam, 3); eps = sum(w*(1 - x)/2 for x, w in z.items())
            assert sum(w*g(sg, d*x, c) for x, w in z.items()) == (H - sg)*d*(1 - 2*eps)
            assert sum(w*g(sg, d*x, c) for x, w in record(lam, 1, True).items()) == seq[1]   # breadth adds nothing here
for h in range(1, 12):                                   # part (e), no switching
    eps = float(sum(w*(1 - x)/2 for x, w in record(F(0), h).items())); assert eps <= .8**h/2
assert max(sum(w*g(F(0), F(3,10)*z, F(2,25)) for z, w in record(F(2,5), h).items()) for h in range(10)) == 0

# ---- breadth against length
def gain0(conf): return sum(w*g(F(0), F(3,10)*z, F(2,25)) for z, w in conf.items())
Bf = lambda l: pos(F(157, 2500) - F(9, 50)*l)
for l in (F(0), F(1,10), F(1,3)): assert gain0(record(l, 1, True)) == Bf(l)
U8 = lambda l: gain0(record(l, 8, start=1 - l))
l, end, k = F(87, 1000), F(209, 650), 0
while l < end:
    r, step = end, F(1)
    while not U8(l) < Bf(r): step *= F(9, 10); r = l + (end - l)*step; assert r - l > F(1, 10**7)
    l = r.limit_denominator(10**9) if r < end else end
    l = min(l, r); k += 1
print("breadth at balance: certified on [0.087, 157/450) with", k, "intervals")
two, one = cash(Q, *S, record(F(1,5), 1, True)), cash(Q, *S, record(F(1,5), 8, start=F(4,5)))
assert two < one; print("cash at target 140, switching 0.2: both paths once %.2f, unlimited one path at least %.2f" % (100*two, 100*one))
two, one = cash(Q, *S, record(F(1,10), 1, True)), cash(Q, *S, record(F(1,10), 12))
assert one < two; print("switching 0.1: both once %.2f, twelve events of one path %.2f" % (100*two, 100*one))

# ---- three-window example and the persistence bound (whole units)
LA, LB = law(S[0]), law(S[1]); JJ = [(p*q, s, t) for s, p in LA.items() for t, q in LB.items()]
def desk(K, Hh):
    m = min(K, Hh)
    N = {(x, y): [(w, min(K-x-y+x*s[1]+y*t[1], Hh-x-y+x*s[0]+y*t[0]),
         (0 if not x else 1 if s[0] == s[1] else -1) + (0 if not y else 1 if t[0] != t[1] else -1)) for w, s, t in JJ]
         for x in range(m + 1) for y in range(m + 1 - x)}
    @lru_cache(None)
    def W(h, r): return (F(0), (0, 0)) if h == 0 else max((x+y+sum(w*W(h-1, q)[0] for w, q, _ in N[x, y]), (x, y)) for x in range(r+1) for y in range(r+1-x))
    @lru_cache(None)
    def L(h, r, k):
        if h == 0: return F(0)
        x, y = W(h, r)[1]; go = lambda u, v: u+v+sum(w*L(h-1, q, k+e) for w, q, e in N[u, v])
        return go(x, y) if k > 0 else go(y, x) if k < 0 else (go(x, y) + go(y, x))/2
    return m, W, L, N
m, W, _, N = desk(4, 3)
assert W(3, 3) == (F(667, 100), (2, 1))
at = lambda x, y: x + y + sum(w*q for w, q, _ in N[x, y])
assert (at(2, 0), at(1, 1)) == (F(39, 10), F(99, 25))
for K, Hh in ((2, 2), (4, 3), (3, 4), (5, 4)):
    m, W, L, _ = desk(K, Hh)
    for T in (4, 8, 14):
        assert sum(W(T, m)[1]) == m and 0 <= W(T, m)[0] - L(T, m, 0) <= F(5, 2)*m
print("persistence: learner within the bound at equal and unequal limits")

# ---- independent invoice shocks
def M(u, n):
    D = {0: 1}; z, o = int(20*2*u), int(20*(H - u))
    for _ in range(n):
        N = {}
        for k, w in D.items():
            for e, v in ((0, z), (1, o), (-1, o)): N[k+e] = N.get(k+e, 0) + w*v
        D = N
    return F(sum(abs(k)*w for k, w in D.items()), 20**n)
pr = lambda n: float((M(S[1], n) - M(S[0], n))/4/n)
assert "%.4f" % pr(32) == "0.0160" and "%.5f" % pr(1024) == "0.00279"; print("invoice shocks: premium %.4f at 32, %.5f at 1024" % (pr(32), pr(1024)))

# ---- figure data
one0, one4 = record(F(0), 1), record(F(2,5), 1)
ks = sorted(set(KNOT))
TAB["premium"] = [["k", "known", "one", "weak", "close"]] + [["%.6f" % k] + ["%.6f" % (V(k, *s, z) - VU(k, *s) if k else 0) for s, z in ((S, FULL), (S, one0), (S, one4), (C, FULL))] for k in ks]
grid = sorted({F(q, 200) for q in range(190, 297)} | {V(k, *S, z) for k in KNOT[2:7] for z in (NONE, FULL, one0)})
TAB["inverse"] = [["q", "none", "one", "known"]] + [["%.6f" % q] + ["%.6f" % cash(q, *S, z) for z in (NONE, one0, FULL)] for q in grid if q >= F(19, 20)]
for name, rows in TAB.items():
    f = HERE / (name + ".csv"); rows = [[str(v) for v in r] for r in rows]
    if WRITE: csv.writer(open(f, "w", newline="")).writerows(rows)
    else: assert list(csv.reader(open(f, newline=""))) == rows, name
print("PASS")
