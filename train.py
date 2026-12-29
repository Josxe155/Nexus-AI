"""Train or continue Nexus AI. No remote inference or pretrained weights required."""
import argparse
import math
import random
from pathlib import Path
import torch
from nexus_ai.model import Config,NexusModel,load_model,save_model
from nexus_ai.data import read_records,split_records,tensorize

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--data",default="data/demo.jsonl")
    p.add_argument("--output",default="models/nexus-demo")
    p.add_argument("--resume",default=None,help="Continue from saved model weights (fresh optimizer)")
    p.add_argument("--steps",type=int,default=300)
    p.add_argument("--batch",type=int,default=8)
    p.add_argument("--context",type=int,default=160)
    p.add_argument("--width",type=int,default=64)
    p.add_argument("--heads",type=int,default=4)
    p.add_argument("--layers",type=int,default=3)
    p.add_argument("--lr",type=float,default=0.001)
    p.add_argument("--seed",type=int,default=42)
    p.add_argument("--save-every",type=int,default=100)
    p.add_argument("--device",choices=["auto","cpu","cuda"],default="auto")
    p.add_argument("--threads",type=int,default=2)
    args=p.parse_args()
    if min(args.steps,args.batch,args.save_every,args.threads)<1 or not 0<args.lr<1:
        p.error("Parámetros de entrenamiento inválidos")
    random.seed(args.seed); torch.manual_seed(args.seed); torch.set_num_threads(args.threads)
    device=("cuda" if torch.cuda.is_available() else "cpu") if args.device=="auto" else args.device
    if device=="cuda" and not torch.cuda.is_available(): p.error("GPU no disponible")
    previous_steps=0
    if args.resume:
        model,metadata=load_model(args.resume,device)
        previous_steps=int(metadata.get("training",{}).get("steps",0))
    else:
        model=NexusModel(Config(args.context,args.width,args.heads,args.layers)).to(device)
    train,val=split_records(read_records(args.data),args.seed)
    x,y=tensorize(train,model.cfg.context)
    vx,vy=tensorize(val,model.cfg.context)
    optimizer=torch.optim.AdamW(model.parameters(),lr=args.lr,weight_decay=0.01)
    print(f"Dispositivo {device}; parámetros {sum(t.numel() for t in model.parameters()):,}; train={len(train)} val={len(val)}",flush=True)
    def evaluate():
        model.eval()
        with torch.no_grad():
            total,count=0.0,0
            for start in range(0,len(vx),args.batch):
                by=vy[start:start+args.batch].to(device)
                _,loss=model(vx[start:start+args.batch].to(device),by)
                n=int((by!=-100).sum()); total+=float(loss)*n; count+=n
        model.train()
        return total/count
    baseline=evaluate()
    print(f"Validación inicial {baseline:.4f}",flush=True)
    model.train()
    for step in range(1,args.steps+1):
        idx=torch.randint(len(x),(args.batch,))
        _,loss=model(x[idx].to(device),y[idx].to(device))
        if not torch.isfinite(loss): raise RuntimeError("Pérdida de entrenamiento no finita")
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.0)
        optimizer.step()
        if step==1 or step%50==0 or step==args.steps: print(f"Paso {step}: loss={loss.item():.4f}",flush=True)
        if step%args.save_every==0 or step==args.steps:
            validation=evaluate()
            if not math.isfinite(validation): raise RuntimeError("Validación no finita")
            info={"steps":previous_steps+step,"train_records":len(train),"validation_records":len(val),"initial_validation_loss":baseline,"validation_loss":validation,"seed":args.seed,"dataset":Path(args.data).name,"experimental":True}
            save_model(model,args.output,info)
            print(f"Checkpoint {step}: val={validation:.4f}",flush=True)
if __name__=="__main__": main()
