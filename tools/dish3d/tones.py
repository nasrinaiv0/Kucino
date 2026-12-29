"""tones.py <dish>: compares every food's colour, seen from above, with its photograph and keeps the correction for the next run."""
import sys,json
import numpy as np,cv2
from here import WORK as E
import pieces
d=sys.argv[1]
p=json.load(open(E/f'plans/{d}.json')); a=cv2.imread(str(E/f'one/{d}.jpg')); ph,mo=a[:620,:620],a[:620,620:1240]
f=E/f'tones/{d}.json'; old=p.get('tones',{}); acc={}
for one,m,own in pieces.wanted(p,E/f'seen/{d}'):
    if one['kind']=='cup' or one.get('pick') or one.get('hold'): continue      # `hold`: its colour is told in the plan
    m=m if one['kind'] in('strew','threads','strands') else own
    for k in (13,7,3):
        s=cv2.resize(cv2.erode(m.astype(np.uint8),np.ones((k,k))),(620,620),interpolation=cv2.INTER_NEAREST)>0
        if s.sum()>40: break
    else: continue
    acc.setdefault(one['name'],([],[])); acc[one['name']][0].append(ph[s]); acc[one['name']][1].append(mo[s])
light_={b['name'] for b in p.get('bodies',[]) if b.get('only_light')}      # two foods in one piece, as meat under its skin: their mean has no hue worth matching
new={}
for n,(x,y) in acc.items():
    # The lit part of each: shadows between the pieces are the light's work, not the food's colour.
    lit=lambda v:(lambda a:a[a.sum(1)>=np.quantile(a.sum(1),.35)].mean(0)[::-1]/255)(np.concatenate(v).astype(float))
    want,got=lit(x),lit(y)
    by=(want*(1-got))/np.maximum(got*(1-want),1e-3)
    v=np.array(old.get(n,[1,1,1]))*by**.85
    # Brightness may move further than hue, or shadows take on a colour of their own.
    m=np.clip(np.exp(np.log(v).mean()),.45,2.2); v=m*np.clip(v/np.exp(np.log(v).mean()),*((.93,1.11) if n in light_ else (.78,1.3)))
    new[n]=v.round(3).tolist()
    print(f'{n:12} photograph {(want*255).round()} model {(got*255).round()}')
json.dump(new,open(f,'w'))
far=max([abs(np.log(np.array(new[n])/np.array(old.get(n,[1,1,1])))).max() for n in new] or [0])
open(E/f'tones/{d}.far','w').write(f'{far:.3f}')

# Texture and shade: how strongly the light changes within a few pixels, and how dark the darkest places are.
y,x=np.mgrid[:620,:620]; food=np.any([cv2.resize((m if one['kind'] in('strew','threads','strands') else own).astype(np.uint8),(620,620))>0 for one,m,own in pieces.wanted(p,E/f'seen/{d}') if one['kind'] not in('cup','lug','paper')],0)
food=cv2.erode(food.astype(np.uint8),np.ones((5,5)))>0
def look(v):
    l=cv2.cvtColor(v,cv2.COLOR_BGR2LAB)[...,0]/2.55; g=lambda s:cv2.GaussianBlur(l.astype(float),(0,0),s)
    return (l-g(1.5))[food].std(),(g(1.5)-g(8))[food].std(),np.quantile(l[food],.06),l[food].std()
a_,b_=look(ph),look(mo)
fine=float(np.clip(p.get('crisp',1)*(a_[0]/max(b_[0],.5))**.9,.1,2.6)); deep_=float(np.clip(p.get('depth',1)*np.exp((b_[2]-a_[2])/28)*(a_[1]/max(b_[1],.5))**.5,.3,1.05))
# The balance of colour: how red, green and blue the dark, the middle and the light third of the food are, in both.
def thirds(v):
    c=cv2.GaussianBlur(v,(0,0),1.2)[food][:,::-1].astype(float); o=np.argsort(c@(.2126,.7152,.0722)); n=len(o); return [c[o[int(n*a):int(n*b)]].mean(0) for a,b in((.02,.25),(.35,.65),(.78,.98))]
def odds(c): c=np.clip(c/255,.02,.98); return c/(1-c)
def strength(v):
    c=cv2.cvtColor(v,cv2.COLOR_BGR2LAB)[food].astype(float)-128; return np.hypot(c[:,1],c[:,2]).mean()
old=p.get('balance',[[1,1,1]]*3); P_,M_=thirds(ph),thirds(mo)
# The tones of the pieces already set the middle right. Here only the dark and the light are set against it.
mid=odds(P_[1])/odds(M_[1])
bal=[[round(float(np.clip(o*(q/m_)**.45,.9,1.13)),3) for o,q,m_ in zip(row,odds(x)/odds(y),mid)] for row,x,y in zip(old,P_,M_)]
col=float(np.clip(p.get('colour',1)*(strength(ph)/max(strength(mo),1))**.3,.75,1.3)); con=float(np.clip(p.get('contrast',1)*(a_[3]/max(b_[3],1))**.4,.75,1.4))
json.dump({'crisp':round(fine,2),'depth':round(deep_,2),'balance':bal,'colour':round(col,3),'contrast':round(con,3)},open(E/f'tones/{d}.look','w'))
print('texture      photograph %.1f model %.1f   folds %.1f %.1f   darkest %.0f %.0f   contrast %.0f %.0f   strength %.0f %.0f   next: crisp %.2f depth %.2f'%(a_[0],b_[0],a_[1],b_[1],a_[2],b_[2],a_[3],b_[3],strength(ph),strength(mo),fine,deep_))
for n_,x,y in zip(('dark','middle','light'),P_,M_): print(f'{n_:12s} photograph {x.round()} model {y.round()}')
