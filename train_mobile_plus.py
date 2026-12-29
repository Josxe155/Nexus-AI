"""Train a compact Spanish mobile model with a task-focused BPE, all weights fresh."""
import argparse, json, os, time, random
from pathlib import Path
import torch
from nexus_ai.lm import LMConfig,NexusLM,train_tokenizer,restore,checkpoint,conversation,decode
from train_lm import sft_rows
from train_compact_plus import build
from train_mini import ANCHORS

def main():
 p=argparse.ArgumentParser();p.add_argument("--steps",type=int,default=1500);p.add_argument("--output",default="models/nexus-mobile-plus");p.add_argument("--resume");p.add_argument("--backup",action="store_true");a=p.parse_args()
 torch.set_num_threads(4);torch.manual_seed(817);random.seed(817);train,test=build()
 if a.resume:
  model,tok,old=restore(a.resume);meta=old["training"]
 else:
  tok=train_tokenizer((s for r in train for s in [r["user"],r["assistant"]]),1100)
  model=NexusLM(LMConfig(tok.get_vocab_size(),128,96,4,4,0.0));meta={}
 x,y,_=sft_rows(tok,train,model.cfg.context);vx,vy,_=sft_rows(tok,test,model.cfg.context)
 # Draw half of each batch from conversational and school knowledge,
 # half from arithmetic so numeric examples cannot swamp the language.
 general=[i for i,r in enumerate(train) if not any(c.isdigit() for c in r["user"])]
 numeric=[i for i,r in enumerate(train) if any(c.isdigit() for c in r["user"])]
 if len(x)!=len(train):raise ValueError("Training rows omitted; rebuild context")
 g=torch.tensor(general);n=torch.tensor(numeric)
 opt=torch.optim.AdamW(model.parameters(),lr=.0011,weight_decay=.01)
 start=time.monotonic();best=float("inf");processed=meta.get("trained_tokens",0);out=Path(a.output)
 def val():
  model.eval();result=[]
  with torch.inference_mode():
   for j in range(0,len(vx),12):
    _,l=model(vx[j:j+12],vy[j:j+12]);result.append(l.item())
  model.train();return sum(result)/len(result)
 initial=val();print("CPU mobile model:",sum(p.numel() for p in model.parameters()),"params",len(x),"train",len(vx),"val, baseline",initial,flush=True)
 for i in range(1,a.steps+1):
  idx=torch.cat([g[torch.randint(len(g),(6,))],n[torch.randint(len(n),(6,))]])
  _,loss=model(x[idx],y[idx]);opt.zero_grad(set_to_none=True);loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.0);opt.step();processed+=int((y[idx]!=-100).sum())
  if i%50==0:print(i,round(loss.item(),3),round(time.monotonic()-start,1),flush=True)
  if i%200==0 or i==a.steps:
   v=val();print("val",v,flush=True)
   if v<best:
    best=v
    info={"version":"mobile-plus-experimental","experimental":True,"random_initialization":True,"parameters":sum(p.numel() for p in model.parameters()),"steps":meta.get("steps",0)+i,"trained_tokens":processed,"train_records":len(train),"validation_records":len(test),"validation_loss":v,"initial_validation_loss":initial,"corpus":"original Spanish instruction examples; balanced arithmetic and general knowledge; frozen prompts excluded"}
    checkpoint(model,tok,out,info)
    if a.backup:
     from huggingface_hub import HfApi
     HfApi(token=os.environ["HF_TOKEN"]).upload_folder(repo_id="Josue155/Nexus-AI",repo_type="space",revision="prototype-research",folder_path=str(out),path_in_repo="models/nexus-mobile-plus",allow_patterns=["config.json","model.safetensors","tokenizer.json"],commit_message=f"Nexus mobile CPU checkpoint {info['steps']}")
     print("Checkpoint mobile respaldado",flush=True)
if __name__=="__main__":main()
