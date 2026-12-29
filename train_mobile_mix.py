"""Experimental continuation from original mobile-plus weights, CPU only.
Mix licensed open Spanish text and short dialogue with existing instruction replay.
Keep frozen held-out tests excluded from instruction samples and select on independent validation.
"""
import argparse, hashlib, random, time, json
from pathlib import Path
import torch
from train_lm import read_jsonl, corpus_split, pack, sft_rows
from train_compact_plus import build
from nexus_ai.lm import restore, checkpoint, encode
from evaluate_lm import CASES

def main():
 p=argparse.ArgumentParser();p.add_argument("--steps",type=int,default=400);p.add_argument("--output",default="models/nexus-mobile-mix");a=p.parse_args()
 torch.manual_seed(2027);random.seed(2027);torch.set_num_threads(4)
 model,tok,meta=restore("models/nexus-mobile-plus");ctx=model.cfg.context
 train,test=build();x,y,_=sft_rows(tok,train,ctx);vx,vy,_=sft_rows(tok,test,ctx)
 frozen={r["user"] for r in test}|{q for q,_ in CASES}|{r["prompt"] for r in read_eval()}
 # Only dialogues with the full prompt and answer fitting the window; no artificial truncation.
 openrows=[r for r in read_jsonl("data/corpus-expanded/chat.jsonl") if r["user"] not in frozen and len(encode(tok,r["user"]))+len(encode(tok,r["assistant"]))+5<=ctx]
 unique={r["user"]:r for r in openrows};openrows=list(unique.values())
 held=[r for r in openrows if int(hashlib.sha256(r["user"].encode()).hexdigest()[:8],16)%10==0]
 heldq={r["user"] for r in held};off=[r for r in openrows if r["user"] not in heldq]
 ox,oy,_=sft_rows(tok,off,ctx);ovx,ovy,_=sft_rows(tok,held,ctx)
 docs,valdocs=corpus_split(read_jsonl("data/corpus-expanded/wiki.jsonl"))
 wt=pack(tok,docs);wv=pack(tok,valdocs)
 def draw(a,b,n,g=None):
  i=torch.randint(len(a),(n,),generator=g);return a[i],b[i]
 def wiki(d,n,g=None):
  ix=torch.randint(len(d)-ctx,(n,),generator=g)[:,None]+torch.arange(ctx+1)[None,:]
  z=d[ix].long();return z[:,:-1],z[:,1:]
 def validate():
  model.eval();g=torch.Generator().manual_seed(61);m=[]
  with torch.inference_mode():
   for a,b in [(vx,vy),(ovx,ovy)]:
    losses=[]
    for i in range(0,len(a),12):
     _,l=model(a[i:i+12],b[i:i+12]);losses.append(l.item())
    m.append(sum(losses)/len(losses))
   lst=[]
   for _ in range(8):
    a,b=wiki(wv,8,g);_,l=model(a,b);lst.append(l.item())
   m.append(sum(lst)/len(lst))
  model.train();return m
 baseline=validate();print("rows",len(off),len(held),"wiki tokens",len(wt),"baseline",baseline,flush=True)
 opt=torch.optim.AdamW(model.parameters(),lr=.00035,weight_decay=.01);start=time.monotonic();best=float("inf");processed=0
 for i in range(1,a.steps+1):
  opt.zero_grad(set_to_none=True)
  parts=[draw(x,y,6),draw(ox,oy,4),wiki(wt,2)]
  for (xx,yy),w in zip(parts,[.50,.35,.15]):
   _,loss=model(xx,yy);(loss*w).backward();processed+=int((yy!=-100).sum())
  torch.nn.utils.clip_grad_norm_(model.parameters(),1.0);opt.step()
  if i%50==0:print("step",i,"seconds",round(time.monotonic()-start,1),flush=True)
  if i%100==0 or i==a.steps:
   v=validate();print("val",v,flush=True)
   score=.50*v[0]+.35*v[1]+.15*v[2]
   if score<best:
    best=score
    info={**meta["training"],"version":"mobile-mix-experimental","mixed_steps":i,"mixed_validation":v,"mixed_baseline":baseline,"open_train":len(off),"open_validation":len(held),"trained_tokens":meta["training"].get("trained_tokens",0)+processed,"mixed_sources":"Wikipedia es and OpenAssistant OASST2 Spanish, plus original instruction replay; heldout excluded"}
    checkpoint(model,tok,Path(a.output),info)
def read_eval():return json.loads(Path("models/nexus-mini/heldout-evaluation.json").read_text())
if __name__=="__main__":main()
