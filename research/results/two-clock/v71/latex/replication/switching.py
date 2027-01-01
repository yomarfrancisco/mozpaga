"""Numerical estimate behind Figure 3. Continuing desk, H = 1, independent 40/10 paths.
The hidden assignment switches with probability lam per window. The desk sees the paired outcome of
every path it uses before the next decision. Average-reward value iteration on a grid of the smaller
free balance and the belief, with linear interpolation and a vanishing probe allowed. NOT a certificate.

    python3 switching.py          compare the two grids (about a minute)
    python3 switching.py --write  rewrite switching.csv"""
import numpy as np,sys,csv
from pathlib import Path
from itertools import product
O=[(1,1),(1,0),(0,1),(0,0)];LA=np.array([.4,.1,.1,.4]);LB=np.array([.1,.4,.4,.1])
def rate(K,lam,NR=60,NP=40,NX=30,iters=400,tol=2e-7):
    R=np.linspace(0,1,NR+1);Pb=np.linspace(.5,1,NP+1)   # belief path1=A >=1/2 by symmetry
    fr=np.linspace(0,.5,NX//2+1); fr=np.concatenate([[0.],[1e-9],fr[1:]])   # share on less likely path; tiny probe allowed
    sh=(NR+1,NP+1,len(fr)); r=np.broadcast_to(R[:,None,None],sh);p=np.broadcast_to(Pb[None,:,None],sh);f=np.broadcast_to(fr[None,None,:],sh)
    z=np.minimum(r,min(K,1.)); y=z*f;x=z-y
    tr=[]
    for i,A in enumerate(O):
        for j,B in enumerate(O):
            wA=LA[i]*LB[j];wB=LB[i]*LA[j]
            w=p*wA+(1-p)*wB
            rn=np.minimum(K-z+x*A[1]+y*B[1],1-z+x*A[0]+y*B[0]);rn=np.clip(rn,0,1)
            both=p*wA/w; one=p*LA[i]/(p*LA[i]+(1-p)*LB[i])
            post=np.where(r==0,p,np.where(f==0,one,both))
            q=lam+(1-2*lam)*post;q=np.maximum(q,1-q)
            a=rn*NR;i0=np.minimum(a.astype(int),NR-1);ta=a-i0
            b=(q-.5)*2*NP;j0=np.minimum(b.astype(int),NP-1);tb=b-j0
            tr.append((np.broadcast_to(w,rn.shape),i0,ta,j0,tb))
    W=np.stack([t[0] for t in tr]);I=np.stack([t[1] for t in tr]);A_=np.stack([t[2] for t in tr]);J=np.stack([t[3] for t in tr]);B_=np.stack([t[4] for t in tr])
    w00=W*(1-A_)*(1-B_);w10=W*A_*(1-B_);w01=W*(1-A_)*B_;w11=W*A_*B_
    h=np.zeros((NR+1,NP+1))
    for it in range(iters):
        Q=z+(w00*h[I,J]+w10*h[I+1,J]+w01*h[I,J+1]+w11*h[I+1,J+1]).sum(0)
        n=Q.max(2); n=.5*n+.5*(h+0) # damping
        d=n-h;h=n-n[0,0]
        if np.ptp(d)<tol: break
    return 2*d.max(),2*d.min()
def need(lam,g):
    lo,hi=1.,1.21
    for _ in range(12):
        k=(lo+hi)/2
        if sum(rate(k,lam,*g))/2>=.625: hi=k
        else: lo=k
    return hi
if __name__=="__main__":
    path=Path(__file__).with_name("switching.csv"); rows=[["lam","coarse","fine"],["0","1.0000","1.0000"]]
    lams=(.01,.02,.05,.1,.15,.2,.25,.3,.4,.5)
    if "--write" in sys.argv:
        for l in lams:
            rows.append([str(l)]+["%.4f"%need(l,g) for g in((60,80,24),(80,160,24))]); print(rows[-1],flush=True)
        csv.writer(open(path,"w",newline="")).writerows(rows)
    else:
        old=list(csv.reader(open(path,newline="")))
        for l in (.1,.5):
            v=need(l,(60,80,24)); w=[r for r in old if r[0]==str(l)][0]; print(l,round(v,4),w); assert abs(v-float(w[1]))<2e-4
        assert all(abs(float(r[1])-float(r[2]))<.0005 for r in old[1:])
        assert abs(float(old[-1][2])-1.19868)<.0005      # agrees with the certified endpoint
    print("PASS")
