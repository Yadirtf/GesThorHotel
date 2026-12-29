"""Dibuja fotos simuladas de franjas de personas inventadas, para medir el lector. Uso en LEEME.md."""
import sys,numpy as np,json,math
from PIL import Image,ImageDraw,ImageFont,ImageFilter
rng=np.random.default_rng(int(sys.argv[2]))
LETRA=sys.argv[4]
def cd(s):
    v=lambda c:0 if c=='<' else int(c) if c.isdigit() else ord(c)-55
    return str(sum(v(c)*(7,3,1)[i%3] for i,c in enumerate(s))%10)
A='GOMEZ RODRIGUEZ CASTELLANOS QUINTERO HOYOS WILCHES YEPES JARAMILLO ZUNIGA FAJARDO VDA<DE<BUITRAGO'.split()
N='MARIA KAREN JOSE WILLIAM XIMENA FABIO QUERUBIN LUZ HUGO VALENTINA DIEGO JACK'.split()
def dg(n):return ''.join(str(rng.integers(10)) for _ in range(n))
def tarjeta():
    s=dg(9);l1=('ICCOL'+s+cd(s)).ljust(30,'<')
    nu=str(rng.integers(1000000000,1199999999)) if rng.random()<.6 else str(rng.integers(5000000,99999999))
    f='%02d%02d%02d'%(rng.integers(50,99),rng.integers(1,13),rng.integers(1,29));e='33%02d%02d'%(rng.integers(1,13),rng.integers(1,29))
    l2=f+cd(f)+'MF'[rng.integers(2)]+e+cd(e)+'COL'+nu.ljust(11,'<')
    l2+=cd(l1[5:30]+l2[0:7]+l2[8:15]+l2[18:29])
    return [l1,l2,nom(30)]
def nom(n):
    return ('<'.join(rng.choice(A,2,replace=False))+'<<'+'<'.join(rng.choice(N,2,replace=False)))[:n].ljust(n,'<')
def pas():
    p='A'+'ABCX'[rng.integers(4)]+dg(6);p=p.ljust(9,'<')
    f='%02d%02d%02d'%(rng.integers(50,99),rng.integers(1,13),rng.integers(1,29));e='33%02d%02d'%(rng.integers(1,13),rng.integers(1,29));o=('CC'+dg(8)).ljust(14,'<')
    l=p+cd(p)+'COL'+f+cd(f)+'F'+e+cd(e)+o+cd(o);l+=cd(l[0:10]+l[13:20]+l[21:43])
    return ['P<COL'+nom(39),l]
def foto(ls,W,dif):
    H=int(W*3/8);n=len(ls[0]);S=2
    cw=W*S*rng.uniform(.80,.93)/n
    f=ImageFont.truetype(LETRA+'/%s.otf'%rng.choice(['ocrb10','ocrb9']),100);f=ImageFont.truetype(f.path,cw*100/f.getlength('A'))
    im=Image.new('L',(W*S,H*S),int(rng.integers(165,235)));d=ImageDraw.Draw(im)
    x0=(W*S-cw*n)/2;lh=cw*2.5;y0=H*S/2-lh*(len(ls)-1)/2+cw*.4
    # guilloches de fondo y texto encima
    for k in range(40):
        a=rng.uniform(5,40);p=rng.uniform(0,6);w=rng.uniform(100,400);yy=rng.uniform(0,H*S)
        d.line([(x,yy+a*math.sin(x/w+p)) for x in range(0,W*S,12)],fill=int(rng.integers(150,215)),width=2)
    ff=ImageFont.truetype(LETRA+'/ocrb7.otf',cw*.9);d.text((x0,y0-lh*1.6),'REGISTRADOR NACIONAL 2023',font=ff,fill=60)
    d.rectangle((0,y0+lh*len(ls)-cw*.3,W*S,H*S),fill=30)
    for i,l in enumerate(ls):
        for j,c in enumerate(l): d.text((x0+cw*(j+.5),y0+i*lh),c,font=f,fill=int(rng.integers(20,60)),anchor='ms')
    g=dif*rng.normal(0,2.2);per=dif*rng.normal(0,.00004/S*1600/W);per2=dif*rng.normal(0,.00004/S*1600/W)
    t=math.radians(g);c,s=math.cos(t),math.sin(t);cx,cy=W*S/2,H*S/2
    M=np.array([[1,0,cx],[0,1,cy],[0,0,1]])@np.array([[c,-s,0],[s,c,0],[per,per2,1]])@np.array([[1,0,-cx],[0,1,-cy],[0,0,1]]);M/=M[2,2]
    im=im.transform(im.size,Image.PERSPECTIVE,M.ravel()[:8],Image.BILINEAR,fillcolor=120)
    im=im.filter(ImageFilter.GaussianBlur(S*W/1600*(.5+dif*abs(rng.normal(0,1.6))))).resize((W,H),Image.BOX)
    a=np.asarray(im,np.float32)
    X,Y=np.meshgrid(np.linspace(-1,1,W),np.linspace(-1,1,H))
    a*=1-dif*.25*(X*rng.normal()+Y*rng.normal()).clip(-1.5,1.5)*.6
    if rng.random()<.3*dif: a+=90*np.exp(-((X-rng.uniform(-1,1))**2+(Y-rng.uniform(-1,1))**2)/.02)
    a+=rng.normal(0,2+5*dif,a.shape)
    return a.clip(0,255).astype('uint8')
sal=sys.argv[1];idx=[]
import os;os.makedirs(sal,exist_ok=True)
for k in range(int(sys.argv[3])):
    ls=tarjeta() if k%2 else pas();dif=(.5,1,1.6)[k%18//6];W=(1600,1080,800)[k%3]
    a=foto(ls,W,dif);a.tofile(f'{sal}/{k}.raw');idx.append([W,a.shape[0],dif,'\n'.join(ls)])
json.dump(idx,open(sal+'/idx.json','w'))
