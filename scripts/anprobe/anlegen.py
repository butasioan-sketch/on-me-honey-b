"""Stoff um den Körper legen: Shirt-Punkte im/zu nah am Körper nach außen schieben, Verschiebung glätten."""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
from figuren import nachbar_matrix

def boden(P, gf, m, k=8):
    """Geschlossene Bodenfläche am Saum (Tripo-Hüllen 002/004): nach unten zeigende Flächen nahe der
    Unterkante, deren Mitte im Körper steckt. Liefert Masken (Flächen, nur-Boden-Ecken)."""
    gf=np.asarray(gf); a,b,c=P[gf[:,0]],P[gf[:,1]],P[gf[:,2]]
    n=np.cross(b-a,c-a); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12; cen=(a+b+c)/3
    kand=(n[:,1]<-0.6)&(cen[:,1]<P[:,1].min()+0.05)
    V=m.vertices; N=m.vertex_normals; d,i=cKDTree(V).query(cen[kand],k=k)
    w=1/(d+1e-4); w/=w.sum(1,keepdims=True)
    bb=(V[i]*w[:,:,None]).sum(1); nn=(N[i]*w[:,:,None]).sum(1)
    innen=((cen[kand]-bb)*nn).sum(1)<0.005
    weg=np.zeros(len(gf),bool); weg[np.where(kand)[0][innen]]=True
    bleibt=np.zeros(len(P),bool); bleibt[gf[~weg].ravel()]=True
    return weg, ~bleibt

def anlegen(P, gf, m, abstand=0.012, runden=24, k=8, radius=0.04, frei=None):
    V=m.vertices; N=m.vertex_normals
    # Normalen zeigen nach außen? (Stichprobe gegen den Schwerpunkt je Höhe)
    baum=cKDTree(V); L=nachbar_matrix(np.asarray(gf),len(P))
    D=np.zeros_like(P)
    from scipy.sparse import coo_matrix, diags
    gb=cKDTree(P); paare=gb.query_pairs(radius,output_type='ndarray')
    ii=np.concatenate([paare[:,0],paare[:,1],np.arange(len(P))]); jj=np.concatenate([paare[:,1],paare[:,0],np.arange(len(P))])
    dd=np.linalg.norm(P[ii]-P[jj],axis=1); ww=np.exp(-(dd/(radius/2))**2)
    R=coo_matrix((ww,(ii,jj)),shape=(len(P),len(P))).tocsr(); R=diags(1/R.sum(1).A1)@R
    for _ in range(runden):
        Q=P+D; d,i=baum.query(Q,k=k)
        # gewichtete Nachbarn: glattere Oberflächennormale und -lage
        w=1/(d+1e-4); w/=w.sum(1,keepdims=True)
        b=(V[i]*w[:,:,None]).sum(1); n=(N[i]*w[:,:,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
        s=((Q-b)*n).sum(1); zu=s<abstand
        if frei is not None: zu&=~frei  # entfernte Bodenfläche zieht nicht am Saum
        D[zu]+= (abstand-s[zu])[:,None]*n[zu]
        # Verschiebung räumlich glätten: Innen- und Außenlage (Kragen, Saum, Ärmel) bewegen sich gemeinsam
        D=R@D
    return P+D, np.linalg.norm(D,axis=1)
