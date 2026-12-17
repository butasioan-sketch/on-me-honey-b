"""Passung je (Produkt, Figur): Transform + Maske der vom Kleidungsstück verdeckten Körperflächen."""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tiefe import tiefenkarte, abfrage
from einpassen import brustmitte

def passung(g, m, J, s=1.0, luft=0.03):
    V=m.vertices; P=g.vertices.copy()
    y0,y1=J['neck'][1]-0.25,J['neck'][1]-0.08
    sel=(V[:,1]>y0)&(V[:,1]<y1)&(np.abs(V[:,0])<0.15)
    brust=V[sel,2].max()-V[sel,2].min(); gt=P[:,2].max()-P[:,2].min()
    sz=max(s,(brust+luft)/gt)
    P=P*[s,s,sz]
    oben=P[np.abs(P[:,0])<0.04][:,1].max()
    t=np.array([0, J['neck'][1]-0.035-oben, brustmitte(V,J)]); P=P+t
    return P, dict(s=s, sz=round(float(sz),4), t=[round(float(x),4) for x in t])

def schultern_senken(P, gf, m, J, rand=0.008):
    """Körperpunkte unter die Oberfläche des Kleidungsstücks drücken (Draufsicht-Tiefenkarte),
    außerhalb des Halses. Nur verdeckte Bereiche ändern sich."""
    V=m.vertices.copy(); K=tiefenkarte(P,gf,0,2,1,0.004); um,_,_,ymax=abfrage(K,V)
    # nur seitlich der Halsbreite (Schulterdach), Kopf/Hals/Kinn bleiben unberührt
    halsb=0.07 if J['neck'][1]>1.25 else 0.055
    w=np.clip((np.abs(V[:,0])-halsb)/0.03,0,1)
    zone=um&(V[:,1]>J['neck'][1]-0.2)&(V[:,1]<J['neck'][1]+0.02)&np.isfinite(ymax)&(w>0)
    ziel=np.minimum(V[:,1],ymax-rand)
    V[zone,1]=V[zone,1]+(ziel[zone]-V[zone,1])*w[zone]
    m.vertices=V; return m

def kragenlinie(P, zc, vorne, h=0.01):
    sel=P[:,2]>zc if vorne else P[:,2]<zc; Q=P[sel]
    lo=P[:,0].min(); n=int((P[:,0].max()-lo)/h)+2; y=np.full(n,-np.inf)
    np.maximum.at(y,((Q[:,0]-lo)/h).astype(int),Q[:,1]); return lo,h,y

def verdeckt(P, gf, m, J):
    V=m.vertices; K=tiefenkarte(P,gf,0,1,2,0.004); um,_,_,_=abfrage(K,V)
    zc=brustmitte(V,J)
    P=P[np.unique(np.asarray(gf))]  # nur Ecken verbliebener Flächen (ohne entfernten Boden)
    unten=P[:,1].min()
    lv=kragenlinie(P,zc,True); lh=kragenlinie(P,zc,False)
    def linie(L,x):
        lo,h,y=L; i=np.clip(((x-lo)/h).astype(int),0,len(y)-1); return y[i]
    kr=np.where(V[:,2]>zc,linie(lv,V[:,0]),linie(lh,V[:,0]))
    # Saumlinie je Spalte: höchste Unterkante von Vorder- und Rückseite; darunter bleibt der Körper
    # (offener Saum: von schräg unten sieht man sonst ins Leere)
    def saumlinie(vorne, h=0.01):
        Q=P[P[:,2]>zc] if vorne else P[P[:,2]<zc]; lo=P[:,0].min(); n=int((P[:,0].max()-lo)/h)+2
        y=np.full(n,np.inf); np.minimum.at(y,((Q[:,0]-lo)/h).astype(int),Q[:,1]); return lo,h,y
    sv,sh=saumlinie(True),saumlinie(False)
    saum=np.maximum(linie(sv,V[:,0]),linie(sh,V[:,0]))
    weg=um&(V[:,1]<kr-0.006)&(V[:,1]>np.where(np.isfinite(saum),saum,unten)+0.03)
    # Fläche ausblenden, wenn alle Ecken verdeckt sind
    return weg[m.faces].all(1), weg
