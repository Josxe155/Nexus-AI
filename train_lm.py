"""Real pretraining then supervised instruction tuning, from fresh random weights."""
import argparse
from array import array
import hashlib
import json
import math
import os
import random
import time
from pathlib import Path
import torch
from nexus_ai.lm import *
from nexus_ai.data import split_records

def read_jsonl(path):
    return [json.loads(line) for line in Path(path).read_text(encoding="utf8").splitlines() if line.strip()]
def corpus_split(rows):
    train=[];val=[]
    for row in rows:
        key=int(hashlib.sha256(str(row["id"]).encode()).hexdigest()[:8],16)
        (val if key%10==0 else train).append(row["text"])
    if not train or not val:raise ValueError("Corpus necesita documentos de entrenamiento y validación")
    return train,val
def pack(tok,docs):
    out=array("i")
    for t in docs:out.extend([BOS,*encode(tok,t),EOS])
    return torch.frombuffer(out,dtype=torch.int32).clone()
def sft_rows(tok,rows,context):
    result=[];skipped=0
    for row in rows:
        q,a=encode(tok,row["user"]),encode(tok,row["assistant"])
        prefix=[BOS,USER,*q,EOS,ASSISTANT]; seq=prefix+a+[EOS]
        if len(seq)-1>context or not a:
            skipped+=1;continue
        x=seq[:-1]; y=seq[1:];y[:len(prefix)-1]=[-100]*(len(prefix)-1)
        pad=context-len(x);result.append((x+[PAD]*pad,y+[-100]*pad))
    if not result:raise ValueError("Sin pares que quepan en contexto")
    return torch.tensor([r[0] for r in result]),torch.tensor([r[1] for r in result]),skipped
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--corpus",default="data/corpus")
    p.add_argument("--demo",default="data/demo.jsonl")
    p.add_argument("--output",default="models/nexus-v2")
    p.add_argument("--resume",default=None)
    p.add_argument("--backup-space",action="store_true",help="Guardar checkpoints exclusivamente en la rama experimental autorizada")
    p.add_argument("--vocab",type=int,default=4096)
    p.add_argument("--context",type=int,default=128)
    p.add_argument("--width",type=int,default=128)
    p.add_argument("--heads",type=int,default=4)
    p.add_argument("--layers",type=int,default=4)
    p.add_argument("--pretrain-steps",type=int,default=1000)
    p.add_argument("--sft-steps",type=int,default=500)
    p.add_argument("--batch",type=int,default=8)
    p.add_argument("--lr",type=float,default=.0006)
    p.add_argument("--sft-lr",type=float,default=.0002)
    p.add_argument("--grad-accum",type=int,default=1)
    p.add_argument("--eval-every",type=int,default=100)
    p.add_argument("--eval-batches",type=int,default=8)
    p.add_argument("--threads",type=int,default=4)
    p.add_argument("--seed",type=int,default=2026)
    p.add_argument("--device",choices=["auto","cpu","cuda"],default="auto")
    args=p.parse_args()
    if min(args.batch,args.eval_every,args.eval_batches,args.grad_accum,args.threads)<1 or min(args.pretrain_steps,args.sft_steps)<0 or args.pretrain_steps+args.sft_steps<1:p.error("Parámetros inválidos")
    random.seed(args.seed);torch.manual_seed(args.seed);torch.set_num_threads(args.threads)
    device=("cuda" if torch.cuda.is_available() else "cpu") if args.device=="auto" else args.device
    if device=="cuda" and not torch.cuda.is_available():p.error("CUDA no disponible")
    if args.backup_space and not os.environ.get("HF_TOKEN"):p.error("Copia remota requiere HF_TOKEN en entorno seguro")
    corpus=Path(args.corpus);output=Path(args.output)
    train_docs,val_docs=corpus_split(read_jsonl(corpus/"wiki.jsonl"))
    chat_rows=read_jsonl(corpus/"chat.jsonl")+read_jsonl(args.demo)
    unique={r["user"]:r for r in chat_rows}
    chat_train,chat_val=split_records(list(unique.values()),args.seed)
    previous={}
    if args.resume:model,tok,m=restore(args.resume,device);previous=m.get("training",{})
    else:
        tok=train_tokenizer([*train_docs,*[t for r in chat_train for t in (r["user"],r["assistant"])]],args.vocab)
        model=NexusLM(LMConfig(tok.get_vocab_size(),args.context,args.width,args.heads,args.layers)).to(device)
    context=model.cfg.context
    train_tokens=pack(tok,train_docs);val_tokens=pack(tok,val_docs)
    sx,sy,skip_train=sft_rows(tok,chat_train,context);vx,vy,skip_val=sft_rows(tok,chat_val,context)
    if min(len(train_tokens),len(val_tokens))<=context:raise ValueError("Corpus insuficiente")
    params=sum(x.numel() for x in model.parameters())
    print(f"{device}; {params:,} parámetros; vocab {model.cfg.vocab}; corpus train {len(train_tokens):,} val {len(val_tokens):,} tokens; SFT {len(sx)} train {len(vx)} val, omitidos {skip_train+skip_val}",flush=True)
    meta={"experimental":True,"random_initialization":True,"seed":args.seed,"parameters":params,"train_documents":len(train_docs),"validation_documents":len(val_docs),"train_tokens":len(train_tokens),"validation_tokens":len(val_tokens),"sft_train":len(sx),"sft_validation":len(vx),"pretrain_steps":previous.get("pretrain_steps",0),"sft_steps":previous.get("sft_steps",0),"trained_tokens":previous.get("trained_tokens",0),"data_sources":json.loads((corpus/"manifest.json").read_text())}
    def getbatch(phase,valid,generator=None):
        if phase=="pretrain":
            data=val_tokens if valid else train_tokens
            starts=torch.randint(len(data)-context,(args.batch,),generator=generator)
            ids=starts[:,None]+torch.arange(context+1)[None,:]
            sample=data[ids].long()
            return sample[:,:-1].to(device),sample[:,1:].to(device)
        x,y=(vx,vy) if valid else (sx,sy)
        idx=torch.randint(len(x),(args.batch,),generator=generator)
        return x[idx].to(device),y[idx].to(device)
    def assess(phase):
        model.eval();g=torch.Generator().manual_seed(args.seed+100)
        sums=count=0
        with torch.inference_mode():
            for _ in range(args.eval_batches):
                x,y=getbatch(phase,True,g);_,loss=model(x,y)
                n=int((y!=-100).sum());sums+=loss.item()*n;count+=n
        model.train()
        return sums/count
    def save_checked(directory,upload=False):
        checkpoint(model,tok,directory,meta)
        if upload and args.backup_space:
            try:
                from huggingface_hub import HfApi
                api=HfApi(token=os.environ["HF_TOKEN"])
                repo="Josue155/Nexus-AI"
                api.upload_folder(repo_id=repo,repo_type="space",revision="prototype-research",folder_path=str(directory),path_in_repo="models/nexus-v2-cpu-expanded/"+directory.name,allow_patterns=["config.json","model.safetensors","tokenizer.json"],commit_message=f"Nexus AI CPU checkpoint {meta['pretrain_steps']}+{meta['sft_steps']}")
                print("Checkpoint remoto verificado:",directory.name,flush=True)
            except Exception as exc:
                print("Copia remota no confirmada:",type(exc).__name__,flush=True)
    def run_phase(phase,steps,lr):
        if not steps:return
        opt=torch.optim.AdamW(model.parameters(),lr=lr,weight_decay=.01,betas=(.9,.95))
        baseline=assess(phase);best=baseline;start=time.monotonic(); model.train()
        meta[phase+"_initial_val"]=baseline
        print(f"{phase} validación inicial {baseline:.4f}",flush=True)
        for i in range(1,steps+1):
            opt.zero_grad(set_to_none=True);total=0
            for _ in range(args.grad_accum):
                x,y=getbatch(phase,False)
                # BF16 on supported GPUs; CPU and other GPUs use FP32.
                with torch.autocast(device_type="cuda",dtype=torch.bfloat16,enabled=device=="cuda" and torch.cuda.is_bf16_supported()):
                    _,loss=model(x,y)
                if not torch.isfinite(loss):raise RuntimeError("Pérdida no finita")
                (loss/args.grad_accum).backward();total+=loss.item()/args.grad_accum
                meta["trained_tokens"]+=int((y!=-100).sum())
            torch.nn.utils.clip_grad_norm_(model.parameters(),1.0)
            opt.step()
            meta[phase+"_steps"]+=1
            if i==1 or i%50==0 or i==steps:print(f"{phase} {i}/{steps} pérdida {total:.4f} tiempo {time.monotonic()-start:.1f}s",flush=True)
            if i%args.eval_every==0 or i==steps:
                v=assess(phase)
                if not math.isfinite(v):raise RuntimeError("Validación no finita")
                meta[phase+"_final_val"]=v
                save_checked(output/"latest",upload=True)
                if v<best:
                    best=v
                    meta[phase+"_best_val"]=best
                    save_checked(output/phase,upload=True)
                print(f"{phase} evaluación {v:.4f}; mejor {best:.4f}",flush=True)
        if (output/phase/"config.json").exists():
            best_model,_,best_meta=restore(output/phase,device)
            model.load_state_dict(best_model.state_dict())
            meta[phase+"_selected_val"]=best_meta["training"][phase+"_final_val"]
            meta[phase+"_selected_step"]=best_meta["training"][phase+"_steps"]
            save_checked(output/"selected",upload=True)
    run_phase("pretrain",args.pretrain_steps,args.lr)
    run_phase("sft",args.sft_steps,args.sft_lr)
    print("Entrenamiento concluido. Los checkpoints son experimentales.",flush=True)
if __name__=="__main__":main()
