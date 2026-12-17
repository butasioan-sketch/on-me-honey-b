"""Schnelle Innen-Prüfung über Tiefenkarten (Vorder-/Rückfläche je Rasterzelle)."""
import numpy as np
def tiefenkarte(P, T, a, b, c, h=0.004):
    """Projektion auf Achsen (a,b); liefert min/max der Achse c je Zelle."""
    lo=P[:,[a,b]].min(0)-h; hi=P[:,[a,b]].max(0)+h
    n=np.ceil((hi-lo)/h).astype(int)+1
    zmin=np.full(n,np.inf); zmax=np.full(n,-np.inf)
    tri=P[T]
    for t in tri:
        q=t[:,[a,b]]; z=t[:,c]
        i0=np.floor((q.min(0)-lo)/h).astype(int); i1=np.ceil((q.max(0)-lo)/h).astype(int)
        gx,gy=np.meshgrid(np.arange(i0[0],i1[0]+1),np.arange(i0[1],i1[1]+1),indexing='ij')
        px=lo[0]+gx*h; py=lo[1]+gy*h
        (x1,y1),(x2,y2),(x3,y3)=q; d=(y2-y3)*(x1-x3)+(x3-x2)*(y1-y3)
        if abs(d)<1e-12: continue
        l1=((y2-y3)*(px-x3)+(x3-x2)*(py-y3))/d; l2=((y3-y1)*(px-x3)+(x1-x3)*(py-y3))/d; l3=1-l1-l2
        m=(l1>=-1e-6)&(l2>=-1e-6)&(l3>=-1e-6)
        if not m.any(): continue
        zz=(l1*z[0]+l2*z[1]+l3*z[2])[m]; ix,iy=gx[m],gy[m]
        np.minimum.at(zmin,(ix,iy),zz); np.maximum.at(zmax,(ix,iy),zz)
    return dict(lo=lo,h=h,zmin=zmin,zmax=zmax,a=a,b=b,c=c)
def abfrage(K, V):
    i=np.round((V[:,[K['a'],K['b']]]-K['lo'])/K['h']).astype(int)
    ok=(i>=0).all(1)&(i[:,0]<K['zmin'].shape[0])&(i[:,1]<K['zmin'].shape[1])
    zmin=np.full(len(V),np.inf); zmax=np.full(len(V),-np.inf)
    zmin[ok]=K['zmin'][i[ok,0],i[ok,1]]; zmax[ok]=K['zmax'][i[ok,0],i[ok,1]]
    imUmriss=np.isfinite(zmin); z=V[:,K['c']]
    return imUmriss, (z>zmin)&(z<zmax), zmin, zmax
