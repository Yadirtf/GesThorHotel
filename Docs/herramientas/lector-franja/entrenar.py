"""Entrena la red que reconoce los signos de la franja de los documentos. Uso en LEEME.md.

Solo usa letras dibujadas por computador: nunca documentos de personas.
"""
import base64,json,sys,time
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
SIG='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<'
W,H=16,20
LETRA=sys.argv[1]
rng=np.random.default_rng(7)
P=48 # paso en puntos al dibujar
fs={}
for n in ('ocrb10','ocrb9','ocrb8','ocrb7'):
    for k in (0.94,1.0,1.06):
        f=ImageFont.truetype(f'{LETRA}/{n}.otf',100); s=P*k*100/f.getlength('A')
        fs[n,k]=ImageFont.truetype(f'{LETRA}/{n}.otf',s)
llaves=list(fs)
def lote(n):
    X=np.zeros((n,H*W),np.float32);Y=rng.integers(0,37,n)
    for i in range(n):
        f=fs[llaves[rng.integers(len(llaves))]]
        im=Image.new('L',(P*4,P*4),255);d=ImageDraw.Draw(im)
        c=SIG[Y[i]]; esp=P
        a,b=(SIG[rng.integers(37)] if rng.random()<.6 else '<' for _ in range(2))
        base=P*2+0.355*f.size
        for q,ch in ((-1,a),(0,c),(1,b)):
            if q and rng.random()<.08: continue
            d.text((P*2+q*esp,base),ch,font=f,fill=0,anchor='ms',stroke_width=int(rng.random()<.25))
        if rng.random()<.8:
            sx,sy=rng.uniform(.9,1.1,2);t=rng.normal(0,.03);sh=rng.normal(0,.04)
            dx,dy=rng.normal(0,.05,2)*P
            C=P*2;ct,st=np.cos(t),np.sin(t)
            m=(sx*ct,-st+sh,0,st,sy*ct,0)
            im=im.transform(im.size,Image.AFFINE,(m[0],m[1],C-m[0]*C-m[1]*C+dx,m[3],m[4],C-m[3]*C-m[4]*C+dy),Image.BILINEAR,fillcolor=255)
        im=im.filter(ImageFilter.GaussianBlur(abs(rng.normal(0,.06))*P+.3))
        x0=P*1.5;y0=P*2-.625*P
        im=im.resize((W,H),Image.BOX,(x0,y0,x0+P,y0+1.25*P))
        a_=np.asarray(im,np.float32)/255
        con=rng.uniform(.25,1);a_=1-(1-a_)*con
        a_=a_+rng.normal(0,rng.uniform(0,.06),a_.shape)*con+np.linspace(-1,1,W)[None]*rng.normal(0,.08)*con+np.linspace(-1,1,H)[:,None]*rng.normal(0,.08)*con
        o=np.sort(a_,None);bg=o[272];ink=o[6]
        X[i]=np.clip((bg-a_)/max(bg-ink,1e-3),0,1).ravel()
    return X,Y
if __name__=='__main__':
    from multiprocessing import Pool
    def uno(s):
        global rng;rng=np.random.default_rng(s);return lote(5000)
    t=time.time()
    with Pool(4) as p: R=p.map(uno,range(100,136))
    X=np.concatenate([r[0] for r in R]);Y=np.concatenate([r[1] for r in R]);print(X.shape,time.time()-t)
    Xt,Yt=X[:10000],Y[:10000];X,Y=X[10000:],Y[10000:]
    HN=48;g=np.random.default_rng(1)
    A=[g.normal(0,1/np.sqrt(W*H)*1.4,(W*H,HN)),np.zeros(HN),g.normal(0,1/np.sqrt(HN),(HN,37)),np.zeros(37)];A=[a.astype(np.float32) for a in A]
    m=[a*0 for a in A];v=[a*0 for a in A];k=0;E=14;B=256;tot=E*len(X)//B
    for e in range(E):
        o=g.permutation(len(X))
        for j in range(0,len(X)-B,B):
            x,y=X[o[j:j+B]]-.3,Y[o[j:j+B]];k+=1
            h=np.maximum(x@A[0]+A[1],0);z=h@A[2]+A[3];q=np.exp(z-z.max(1,keepdims=True));q/=q.sum(1,keepdims=True)
            T=np.full_like(q,.03/37);T[np.arange(B),y]+=.97;dz=(q-T)/B;dh=(dz@A[2].T)*(h>0)
            G=[x.T@dh+1e-5*A[0],dh.sum(0),h.T@dz+1e-5*A[2],dz.sum(0)]
            lr=2e-3*(1-k/tot)+1e-5
            for i in range(4):
                m[i]=.9*m[i]+.1*G[i];v[i]=.999*v[i]+.001*G[i]**2
                A[i]=A[i]-lr*(m[i]/(1-.9**k))/(np.sqrt(v[i]/(1-.999**k))+1e-8)
        z=np.maximum((Xt-.3)@A[0]+A[1],0)@A[2]+A[3];print(e,(z.argmax(1)==Yt).mean(),flush=True)
    err={}
    for a,b in zip(z.argmax(1),Yt):
        if a!=b: err[SIG[b]+SIG[a]]=err.get(SIG[b]+SIG[a],0)+1
    print(sorted(err.items(),key=lambda t:-t[1])[:12])
    esc=[float(np.abs(a).max()/127) for a in A];q=[np.round(a/s).astype(np.int8) for a,s in zip(A,esc)]
    z=np.maximum((Xt-.3)@(q[0]*esc[0])+q[1]*esc[1],0)@(q[2]*esc[2])+q[3]*esc[3];print('int8',(z.argmax(1)==Yt).mean())
    b=base64.b64encode(b''.join(a.tobytes() for a in q)).decode();print(len(b))
    json.dump({'escalas':esc,'pesos':b},open('pesos.json','w'))
