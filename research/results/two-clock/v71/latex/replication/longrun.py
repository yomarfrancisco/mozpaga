"""Certificate for Theorem 4, prior desk: rate at K = 1.19867 is below 5/8, at 1.19868 above it.
NumPy builds the potential; a second pass in Python integers checks every residual."""
from collections import Counter
from fractions import Fraction as F
from itertools import product
import numpy as np
if not __debug__: raise RuntimeError("Enable assertions")
# Lags are 1 or 2. Equal split. (i,j) count paths with late payment, late cash.
weights=Counter()
for u,p in enumerate([4,1,1,4]):
    for v,q in enumerate([1,4,4,1]):
        weights[u//2+v//2,u%2+v%2]+=p*q
assert sum(weights.values())==100
N=100000
M=10**13
assert M%N==0 and 1000*M<2**63
r=np.arange(N+1,dtype=np.int64)
def certify(t):
    # At r=i/N next states have denominator 2N. The piecewise-linear
    # potential has values h[i]/M. Interpolation at half knots is exact.
    idx=[(w,2*N-np.maximum(i*r,j*r-2*t)) for (i,j),w in weights.items()]
    assert all(0<=k.min() and k.max()<=2*N for w,k in idx)
    h=r*(M//N)
    for step in range(57):
        assert h.min()>=-M and h.max()<=M
        e=sum(w*(h[k//2]+h[(k+1)//2]) for w,k in idx)
        D=r*(200*M//N)+e-200*h
        if step<56:
            h=h+(D-D[-1])//200
    # Check extrema using Python integers in a separate pass.
    h=list(map(int,h))
    def residual(i):
        v=200*(i*(M//N)-h[i])
        for (j,k),w in weights.items():
            z=2*N-max(j*i,k*i-2*t)
            v+=w*(h[z//2]+h[(z+1)//2])
        return v
    values=[residual(i) for i in range(N+1)]
    assert (min(values),max(values))==(int(D.min()),int(D.max()))
    bounds=tuple(F(d,200*M) for d in [min(values),max(values)])
    print('K/H',F(N+t,N),'residual range',*bounds,tuple(map(float,bounds)))
    return bounds
assert certify(19867)[1]<F(5,8)<certify(19868)[0]
lo,hi=(F(100*t,N+t) for t in [19867,19868])
assert F(16565,1000)<lo<hi<F(16575,1000)
print('Saving in percent at specified target:',float(lo),float(hi))
print('PASS')
