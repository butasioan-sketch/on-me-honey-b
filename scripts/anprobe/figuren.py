"""Schaufensterpuppen aus MakeHuman (CC0): Figur erzeugen, Arme stellen, Kopf glätten, Shirt einpassen."""
import os, sys, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import trimesh
from scipy.sparse import coo_matrix, diags

FIGUREN = {"mann": "caucasian-male-young", "frau": "caucasian-female-young",
           "junge": "caucasian-male-child", "maedchen": "caucasian-female-child"}

def lade_basis(p):
    v=[]; gruppen={}; grp=None
    for line in open(p):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '): grp=line.split()[1]
        elif line.startswith('f '):
            gruppen.setdefault(grp,[]).append([int(a.split('/')[0])-1 for a in line.split()[1:]])
    return np.array(v), gruppen

def lade_target(p,n):
    d=np.zeros((n,3))
    for line in open(p):
        if line[0] in '#\n': continue
        a=line.split(); d[int(a[0])]=[float(x) for x in a[1:4]]
    return d

def dreiecke(quads):
    t=[]
    for q in quads:
        t.append([q[0],q[1],q[2]])
        if len(q)==4: t.append([q[0],q[2],q[3]])
    return np.array(t)

def gelenk(v, gruppen, name):
    ids=np.unique(np.array(gruppen[name]).ravel()); return v[ids].mean(0)

def nachbar_matrix(tri, n):
    i=np.concatenate([tri[:,0],tri[:,1],tri[:,2],tri[:,1],tri[:,2],tri[:,0]])
    j=np.concatenate([tri[:,1],tri[:,2],tri[:,0],tri[:,0],tri[:,1],tri[:,2]])
    A=coo_matrix((np.ones(len(i)),(i,j)),shape=(n,n)).tocsr(); A.data[:]=1
    return diags(1/np.maximum(A.sum(1).A1,1))@A

def figur(dl, name, arm_grad=0.0, kopf_glatt=True):
    v,gr=lade_basis(dl+'/base.obj')
    v=v+lade_target(f'{dl}/{FIGUREN[name]}.target',len(v))
    J={k:gelenk(v,gr,'joint-'+k) for k in ['ground','neck','head','l-shoulder','r-shoulder','l-elbow','r-elbow','l-hand','r-hand','spine-1','spine-3','pelvis']}
    tri=dreiecke(gr['body']); n=len(v)
    # Arme in der Frontalebene um das Schultergelenk drehen (weich ausgeblendet zur Achsel hin)
    if arm_grad:
        for s,sg in (('l',1),('r',-1)):
            sh=J[f'{s}-shoulder']; rel=(v[:,0]-sh[0])*np.sign(sh[0])
            w=np.clip((rel+0.25)/0.6,0,1); w=w*w*(3-2*w)
            w[np.abs(v[:,1]-sh[1])>4]=0  # nur Armhöhe (dm)
            a=np.radians(arm_grad)*np.sign(sh[0])*w
            dx,dy=v[:,0]-sh[0],v[:,1]-sh[1]
            v[:,0]=np.where(w>0,sh[0]+dx*np.cos(a)-dy*np.sin(a),v[:,0])
            v[:,1]=np.where(w>0,sh[1]+dx*np.sin(a)+dy*np.cos(a),v[:,1])
    # Kopf zur glatten Puppenform: Laplace-Glättung oberhalb des Halses, weich eingeblendet
    if kopf_glatt:
        # Taubin-Glättung (schrumpft nicht): Gesicht wird zur glatten Puppenform, Hals bleibt
        L=nachbar_matrix(tri,n); hn=J['neck'][1]; hk=J['head'][1]
        hw=np.clip((v[:,1]-(hn+0.35*(hk-hn)))/(0.45*(hk-hn)+1e-6),0,1)[:,None]
        for _ in range(60):
            v=v+0.5*hw*(L@v-v); v=v-0.53*hw*(L@v-v)
    benutzt=np.unique(tri.ravel()); m=np.zeros(n,bool); m[benutzt]=True
    neu=-np.ones(n,int); neu[benutzt]=np.arange(len(benutzt))
    V=(v[benutzt]-[0,J['ground'][1],0])*0.1; V[:,0]-=0  # dm → m, Füße auf y=0
    Jm={k:(x-[0,J['ground'][1],0])*0.1 for k,x in J.items()}
    return trimesh.Trimesh(V, neu[tri], process=False), Jm

def kleid(pfad):
    d=json.load(open(pfad)); return trimesh.Trimesh(np.array(d['P']).reshape(-1,3), np.array(d['T']).reshape(-1,3), process=False)

if __name__=='__main__':
    dl=sys.argv[1]
    for name in FIGUREN:
        m,J=figur(dl,name)
        print(name,'Höhe',round(m.bounds[1][1],3),'Hals',J['neck'].round(3),'Schulter l',J['l-shoulder'].round(3),'Ellbogen l',J['l-elbow'].round(3))
