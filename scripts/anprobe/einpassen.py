"""Shirt auf Figur setzen: Kragen an Halsansatz, Tiefe an Brustmitte, kleinste Größe mit wenig Durchstich."""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tiefe import tiefenkarte, abfrage
def brustmitte(V, J):
    y0,y1=J['neck'][1]-0.25,J['neck'][1]-0.08
    m=(V[:,1]>y0)&(V[:,1]<y1)&(np.abs(V[:,0])<0.12)
    return (V[m,2].max()+V[m,2].min())/2
def durchstich(g_vert, g_faces, V, J, h=0.004):
    K=tiefenkarte(g_vert,g_faces,0,1,2,h); um,drin,_,_=abfrage(K,V)
    lo=g_vert[:,1].min(); sel=(V[:,1]>lo+0.02)&(V[:,1]<J['neck'][1]-0.04)
    rumpf=np.abs(V[:,0])<J['l-shoulder'][0]*0.85
    return sel&((um&~drin)|(~um&rumpf)), K
def setze(g, V, J, s):
    P=g.vertices.copy()*s
    oben=P[np.abs(P[:,0])<0.04][:,1].max()
    return P+[0, J['neck'][1]-0.035-oben, brustmitte(V,J)]
