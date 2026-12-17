import os, sys, json, base64, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figuren import figur, kleid
from maske import passung, verdeckt
from anlegen import anlegen, boden
from plan import PLAN
dl, aus = sys.argv[1], sys.argv[2]; arm=float(sys.argv[3]) if len(sys.argv)>3 else 0
nur=sys.argv[4].split(',') if len(sys.argv)>4 else list(PLAN)
for f in nur:
    m,J=figur(dl,f,arm_grad=arm); 
    nrm=m.vertex_normals; c=m.vertices.mean(0); print(f,'Normalen außen:',round(float(((m.vertices-c)*nrm).sum(1).mean()>0),0),flush=True)
    m.export(f'{aus}/puppe-{f}.glb')
    for s in PLAN[f]:
        g=kleid(f'g{s}.json'); P,T=passung(g,m,J,luft=0.0)
        bweg,frei=boden(P,g.faces,m)
        P2,mag=anlegen(P,g.faces,m,abstand=0.012 if J['neck'][1]>1.25 else 0.009,frei=frei)
        fweg,_=verdeckt(P2,g.faces[~bweg],m,J)
        np.save(f'{aus}/boden-{s}-{f}.npy',bweg)
        bits=np.packbits(fweg.astype(np.uint8),bitorder='little').tobytes()
        np.save(f'{aus}/kleid-{s}-{f}.npy',P2.astype(np.float32))
        json.dump(dict(sku=s,figur=f,flaechen=int(len(fweg)),verdeckt=base64.b64encode(bits).decode()),open(f'{aus}/passung-{s}-{f}.json','w'))
        print(f,s,'verschoben: Median',round(float(np.median(mag))*1000,1),'mm, max',round(float(mag.max())*1000,1),'mm, >5 mm:',int((mag>0.005).sum()),'von',len(mag),'| verdeckt',int(fweg.sum()),'| Boden entfernt',int(bweg.sum()),flush=True)
