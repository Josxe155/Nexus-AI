"""Train Nexus Vision Mini from scratch, on CPU, using entirely original synthetic art.
The input is a named category and five continuous random latent variables; output
is a 32x32 grayscale raster. Palettes are an explicit rendering transformation,
not learned color generation. No external datasets, images, models or services.
"""
import argparse, base64, hashlib, json, os, time
from pathlib import Path
os.environ.setdefault("OPENBLAS_NUM_THREADS","2")
os.environ.setdefault("OMP_NUM_THREADS","2")
import numpy as np
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[1]
SIDE=32
CATS=["montanas","planeta","mar","formas"]
H=SIDE*2
X=(np.arange(H,dtype=np.float32)[None,:]+.5)/H
Y=(np.arange(H,dtype=np.float32)[:,None]+.5)/H

def mix(img, mask, value):
    return np.where(mask,value,img)

def raster(cat,z):
    """Original category renderer; raster targets are never called by browser inference."""
    a,b,c,d,e=z
    fog=np.clip(.18 + .36*Y + .035*a,0,1)
    if cat==0:
        img=np.broadcast_to(fog,(H,H)).copy()
        sx=.27+.28*(a+1)/2; sy=.20+.08*b
        rr=.11+.025*c
        img=mix(img,(X-sx)**2+(Y-sy)**2 < rr**2,.91)
        peak=.43+.08*a + .37*np.abs(X-(.26+.12*b))+.1*np.abs(np.sin((X+.2*c)*8))
        second=.36+.09*d+.62*np.abs(X-(.67+.08*e))
        img=mix(img,Y>np.minimum(peak,second),.36)
        ridge=.61+.09*c-.13*np.sin((X+.15*d)*6) + .065*np.sin(X*13)
        img=mix(img,Y>ridge,.17)
        front=.79+.05*b + .045*np.cos((X+.15*e)*9)
        img=mix(img,Y>front,.055)
    elif cat==1:
        img=np.broadcast_to(.065+.065*(1-Y),(H,H)).copy()
        px=.49+.10*a; py=.44+.07*b; r=.25+.035*c
        dx=X-px; dy=Y-py
        angled=dy+.28*dx
        ring=(dx/(r*1.62))**2+(angled/(r*.48))**2
        ringmask=(ring>.74)&(ring<1.17)
        img=mix(img,ringmask,.48)
        body=(dx*dx+dy*dy)<r*r
        shade=.57+.23*np.clip(1-np.sqrt(((dx+r*.23)/r)**2+((dy+r*.30)/r)**2),0,1)
        band=np.sin((dy+.20*dx)*34+d)*.05
        img=mix(img,body,shade+band)
        img=mix(img,ringmask & (angled>0),.75)
        # one tiny moon with smooth latent position
        mx=.82+.045*d;my=.16+.045*e
        img=mix(img,(X-mx)**2+(Y-my)**2<(.055+.006*d)**2,.84)
    elif cat==2:
        img=np.broadcast_to(.27+.30*Y+.03*d,(H,H)).copy()
        horizon=.54+.04*b;sx=.45+.18*a;sy=.27+.065*c
        img=mix(img,(X-sx)**2+(Y-sy)**2<(.11+.018*e)**2,.93)
        sea=.17+.04*np.sin(Y*63+2*np.sin(X*7)) + .10*np.exp(-((X-sx)/(.12+.16*(Y-horizon)))**2)
        img=mix(img,Y>horizon,sea)
        boat=.40+.11*d
        hull=(Y>.71)&(Y<.773)&(np.abs(X-boat)<(.12-(Y-.71)*.62))
        sail=(Y>.39)&(Y<.71)&(X<boat+.01)&(X>boat-.20*(Y-.39)/.32)
        sail2=(Y>.46)&(Y<.69)&(X>boat+.026)&(X<boat+.13*(Y-.46)/.23+.026)
        mast=(np.abs(X-boat-.012)<.013)&(Y>.37)&(Y<.73)
        img=mix(img,sail,.78);img=mix(img,sail2,.54);img=mix(img,mast,.09);img=mix(img,hull,.075)
    else:
        img=np.broadcast_to(.10+.18*(1-Y)+.025*b,(H,H)).copy()
        cx=.35+.08*a;cy=.35+.08*b;r=.24+.028*c
        img=mix(img,(X-cx)**2+(Y-cy)**2<r*r,.72)
        rx=.58+.055*d;ry=.60+.04*e
        dx=X-rx;dy=Y-ry
        square=(np.abs(dx+.36*dy)<.18+.018*c)&(np.abs(dy-.36*dx)<.19)
        img=mix(img,square,.46)
        r2=.14+.016*d;ring=(X-.70-.05*a)**2+(Y-.29-.04*b)**2
        img=mix(img,(ring<r2*r2)&(ring>(r2*.69)**2),.91)
        line=(Y>.80+.04*e)&(Y<.84+.04*e)&(X>.12)&(X<.80)
        img=mix(img,line,.78)
    return np.clip(img.reshape(SIDE,2,SIDE,2).mean(axis=(1,3)),0,1)

def dataset(n,seed):
    rng=np.random.default_rng(seed)
    cats=np.arange(n)%len(CATS);rng.shuffle(cats)
    latents=rng.uniform(-1,1,size=(n,5)).astype("float32")
    inputs=np.concatenate([np.eye(len(CATS),dtype="float32")[cats],latents],1)
    targets=np.stack([raster(int(cat),z).reshape(-1) for cat,z in zip(cats,latents)]).astype("float32")
    return inputs,targets,cats,latents

def init(seed):
    rng=np.random.default_rng(seed);dims=[len(CATS)+5,96,128,SIDE*SIDE]
    layers=[]
    for a,b in zip(dims,dims[1:]):
        w=(rng.standard_normal((a,b))*np.sqrt(2/a)).astype("float32")
        if b==SIDE*SIDE:w*=.12
        layers += [w,np.zeros(b,dtype="float32")]
    layers[-1][:]=-.55
    return layers

def forward(x,params):
    w,b,w2,b2,w3,b3=params
    a=np.maximum(x@w+b,0)
    h=np.maximum(a@w2+b2,0)
    raw=np.clip(h@w3+b3,-18,18)
    p=1/(1+np.exp(-raw))
    return a,h,p

def train(x,y,p,steps,seed):
    rng=np.random.default_rng(seed)
    m=[np.zeros_like(t) for t in p];v=[np.zeros_like(t) for t in p]
    losses=[]
    for step in range(1,steps+1):
        idx=rng.integers(0,len(x),96)
        xb=x[idx];yb=y[idx]
        a,h,out=forward(xb,p)
        dz=2*(out-yb)*out*(1-out)/out.size
        dh=(dz@p[4].T)*(h>0); da=(dh@p[2].T)*(a>0)
        gradients=[xb.T@da,da.sum(0),a.T@dh,dh.sum(0),h.T@dz,dz.sum(0)]
        lr=.003*(.4+.6*(1-step/steps))
        for i,g in enumerate(gradients):
            m[i]=.9*m[i]+.1*g;v[i]=.999*v[i]+.001*g*g
            p[i]-=lr*(m[i]/(1-.9**step))/(np.sqrt(v[i]/(1-.999**step))+1e-7)
        if step%200==0 or step==1:
            loss=float(np.mean((out-yb)**2));losses.append((step,loss));print(step,loss,flush=True)
    return losses

def quantize(p):
    records=[];q=[]
    for tensor in p:
        scale=max(float(np.max(np.abs(tensor)))/127,1e-8)
        int8=np.rint(tensor/scale).clip(-127,127).astype("int8")
        records.append({"shape":list(tensor.shape),"scale":scale,"data":base64.b64encode(int8.tobytes()).decode("ascii")})
        q.append(int8.astype("float32")*scale)
    return records,q

def grid(samples,cats,path):
    palette=np.array([[8,16,28],[34,61,85],[104,134,156],[240,154,97],[255,236,187]],dtype=float)
    n=8;cell=144
    grid=Image.new("RGB",(n*cell, len(CATS)*(cell+20)),(18,18,18));draw=ImageDraw.Draw(grid)
    for cat in range(len(CATS)):
        ids=np.flatnonzero(cats==cat)[:n]
        for j,k in enumerate(ids):
            value=np.clip(samples[k].reshape(SIDE,SIDE),0,1)*(len(palette)-1)
            low=np.floor(value).astype(int);hi=np.minimum(low+1,len(palette)-1)
            rgb=(palette[low]*(1-(value-low)[...,None])+palette[hi]*(value-low)[...,None]).astype("uint8")
            im=Image.fromarray(rgb,"RGB").resize((cell,cell),Image.Resampling.NEAREST)
            grid.paste(im,(j*cell,cat*(cell+20)))
        draw.text((4,cat*(cell+20)+cell+2),CATS[cat],fill="white")
    grid.save(path)

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--steps",type=int,default=2000);ap.add_argument("--out",type=Path,default=ROOT/"models/vision-mini");args=ap.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    start=time.time()
    x,y,cat,_=dataset(4096,1743)
    xt,yt,ct,zt=dataset(256,8069)
    p=init(5207)
    init_error=float(np.mean((forward(xt,p)[-1]-yt)**2))
    means=np.stack([y[cat==i].mean(0) for i in range(len(CATS))])
    baseline_error=float(np.mean((means[ct]-yt)**2))
    losses=train(x,y,p,args.steps,9017)
    records,q=quantize(p)
    trained=forward(xt,p)[-1];generated=forward(xt,q)[-1]
    mse=lambda a,b:float(np.mean((a-b)**2))
    pred=np.argmin(((generated[:,None,:]-means[None,:,:])**2).mean(2),axis=1)
    diversity={CATS[i]:float(generated[ct==i].std(0).mean()) for i in range(len(CATS))}
    metrics={"training_examples":len(x),"held_out_examples":len(xt),"train_seed":1743,"held_out_seed":8069,"parameters":sum(t.size for t in p),"steps":args.steps,"initial_mse":init_error,"category_mean_mse":baseline_error,"trained_mse":mse(trained,yt),"quantized_mse":mse(generated,yt),"quantization_mse":mse(generated,trained),"nearest_category_accuracy":float((pred==ct).mean()),"category_mse":{CATS[i]:mse(generated[ct==i],yt[ct==i]) for i in range(len(CATS))},"diversity":diversity,"elapsed_seconds":round(time.time()-start,2),"losses":losses}
    model={"version":1,"classes":CATS,"side":SIDE,"latent":5,"architecture":[9,96,128,1024],"layers":records,"parameters":metrics["parameters"],"training":"original synthetic grayscale illustrations; conditional MLP, CPU, random initialization; no external model","evaluation":{k:v for k,v in metrics.items() if k!="losses"}}
    data=json.dumps(model,separators=(",",":")).encode()
    (args.out/"model.json").write_bytes(data)
    metrics["checkpoint_bytes"]=len(data);metrics["checkpoint_sha256"]=hashlib.sha256(data).hexdigest()
    (args.out/"evaluation.json").write_text(json.dumps(metrics,indent=2)+"\n")
    grid(generated,ct,str(Path("/tmp/nexus-vision-mini-generated.png")))
    grid(yt,ct,str(Path("/tmp/nexus-vision-mini-targets.png")))
    fixture={"input":xt[:4].tolist(),"output":generated[:4].tolist()}
    (args.out/"parity.json").write_text(json.dumps(fixture,separators=(",",":")))
    print(json.dumps(metrics,indent=2))
if __name__=="__main__":main()
