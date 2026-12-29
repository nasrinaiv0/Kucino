"""fit.py <dish>: lays the model, seen from straight above, over its photograph, and makes the sheet of nine pictures."""
import sys,os,json,cv2,numpy as np
from here import WORK as E
d=sys.argv[1]
photo=cv2.imread(f'{E}/seen/{d}/crop.png'); shot=cv2.imread(f'{E}/above/{d}.png',-1)
plan=json.load(open(f'{E}/plans/{d}.json')); n=1024
moved=any('move' in l for l in plan.get('layers',[]))
solid=(shot[...,3]>235).astype(np.uint8); _,names,st,_=cv2.connectedComponentsWithStats(solid); i=1+st[1:,4].argmax(); x,y,w,h=st[i][:4]
line=None
try: line=np.array(json.load(open(f'{E}/seen/{d}/rim.json')))
except Exception: pass
cx,cy,r=plan['circle']; k=512/(r*1.04)
if line is not None and 'oval' in plan:
    q=(line-(cx,cy))*k+512; lo,hi=q.min(0),q.max(0)
else: lo,hi=np.array([512-512/1.04]*2),np.array([512+512/1.04]*2)
sx,sy=(hi-lo)/(w,h); s=(sx+sy)/2; m=np.float32([[s,0,(lo[0]+hi[0])/2-s*(x+w/2)],[0,s,(lo[1]+hi[1])/2-s*(y+h/2)]])
rgb=shot[...,:3].astype(np.float32)*(shot[...,3:]/255.)+np.float32([201,220,233])*(1-shot[...,3:]/255.)
top=cv2.warpAffine(rgb.astype(np.uint8),m,(n,n),flags=cv2.INTER_AREA,borderValue=(201,220,233))
# A model is raised, so what stands high is seen a little larger: the best small zoom and shift is found first.
g=lambda i:cv2.createCLAHE(3,(8,8)).apply(cv2.cvtColor(i,cv2.COLOR_BGR2GRAY))
f=float(plan.get('food',.84)); yy,xx=np.mgrid[:n,:n]; food=(np.hypot(xx-512,yy-512)<492*f)
if line is not None and 'oval' in plan:
    q=((line-(cx,cy))*k*f+512).round().astype(np.int32); food=cv2.fillPoly(np.zeros((n,n),np.uint8),[q],1)>0
a,b=(cv2.GaussianBlur(g(i),(0,0),3).astype(np.float32) for i in (photo,top))
def score(z,dx,dy):
    t=cv2.warpAffine(b,np.float32([[z,0,512*(1-z)+dx],[0,z,512*(1-z)+dy]]),(n,n)); p,q=a[food],t[food]; return float(np.corrcoef(p,q)[0,1])
best=max(((score(z,dx,dy),z,dx,dy) for z in (.94,.97,1,1.03) for dx in (-12,-6,0,6,12) for dy in (-12,-6,0,6,12)))
_,z,dx,dy=best; best=max(((score(zz,ddx,ddy),zz,ddx,ddy) for zz in (z-.015,z,z+.015) for ddx in (dx-3,dx,dx+3) for ddy in (dy-3,dy,dy+3)))
c,z,dx,dy=best; fitd=cv2.warpAffine(top,np.float32([[z,0,512*(1-z)+dx],[0,z,512*(1-z)+dy]]),(n,n))
edge=lambda i:cv2.Canny(cv2.GaussianBlur(g(i),(0,0),2.2),50,120)
over=cv2.addWeighted(photo,.35,np.full_like(photo,255),.65,0); over[cv2.dilate(edge(photo),np.ones((2,2)))>0]=(40,40,220); over[cv2.dilate(edge(fitd),np.ones((2,2)))>0]=(200,120,0)
fine=lambda i:np.abs(g(i).astype(float)-cv2.GaussianBlur(g(i),(0,0),2))[food].mean()
sharp=fine(fitd)/fine(photo)
T=620; shown=cv2.imread(f'{E}/seen/{d}/untouched.png') if {'mend','beyond'}&plan.keys() else None; shown=photo if shown is None else cv2.resize(shown,(photo.shape[1],photo.shape[0])); row=[cv2.resize(i,(T,T),interpolation=cv2.INTER_AREA) for i in ((shown,top,np.full_like(photo,235)) if moved else (shown,fitd,over))]
whole=np.vstack([np.hstack(row),np.zeros((1240,1860,3),np.uint8) if os.environ.get('QUICK') else cv2.imread(f'{E}/one/{d}.views.jpg')])
for n,t in enumerate(('photograph','model from above','outlines: red photograph, blue model','usual view','turned','low','close','close from behind','photograph 03')):
    x,y=(n%3)*T+8,(n//3)*T+22; cv2.rectangle(whole,(x-8,y-22),(x+len(t)*10+4,y+8),(255,255,255),-1); cv2.putText(whole,t,(x,y),0,.55,(0,0,0),1,cv2.LINE_AA)
cv2.imwrite(f'{E}/one/{d}.jpg',whole,[1,88])
print('fit: not measured, a piece was moved from its place on the photograph. Compare angles by eye.' if moved else f'fit: shapes agree {c*100:.0f} of 100, sharpness {sharp*100:.0f}% of the photograph.')
