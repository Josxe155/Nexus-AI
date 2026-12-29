"""Nexus AI v2: a byte-level BPE tokenizer and a randomly initialized causal LM."""
from dataclasses import dataclass,asdict
from pathlib import Path
import hashlib
import json
import torch
from torch import nn
from torch.nn import functional as F
from tokenizers import Tokenizer,models,normalizers,pre_tokenizers,decoders,trainers
from safetensors.torch import save_file,load_file
from .model import Block

SPECIAL=["<|pad|>","<|bos|>","<|eos|>","<|user|>","<|assistant|>"]
PAD,BOS,EOS,USER,ASSISTANT=range(5)
def escape_markers(text):
    return text.replace("<|","‹|")
def train_tokenizer(texts, vocab=4096):
    tok=Tokenizer(models.BPE())
    tok.normalizer=normalizers.NFC()
    tok.pre_tokenizer=pre_tokenizers.ByteLevel(add_prefix_space=False)
    tok.decoder=decoders.ByteLevel()
    trainer=trainers.BpeTrainer(vocab_size=vocab,min_frequency=2,special_tokens=SPECIAL,
                                initial_alphabet=pre_tokenizers.ByteLevel.alphabet(),show_progress=False)
    tok.train_from_iterator((escape_markers(t) for t in texts),trainer=trainer)
    if [tok.token_to_id(t) for t in SPECIAL]!=list(range(5)):
        raise ValueError("IDs reservados incorrectos")
    return tok
def encode(tok,text):
    return tok.encode(escape_markers(text),add_special_tokens=False).ids
def decode(tok,ids):
    return tok.decode(ids,skip_special_tokens=True)
@dataclass(frozen=True)
class LMConfig:
    vocab:int
    context:int=128
    width:int=128
    heads:int=4
    layers:int=4
    dropout:float=.05
    def __post_init__(self):
        if not 261<=self.vocab<=65536 or not 16<=self.context<=4096:
            raise ValueError("Vocabulario o contexto inválido")
        if not 32<=self.width<=1024 or not 1<=self.heads<=self.width or self.width%self.heads or not 1<=self.layers<=24:
            raise ValueError("Arquitectura inválida")
        if not 0<=self.dropout<1:
            raise ValueError("Dropout inválido")
class NexusLM(nn.Module):
    def __init__(self,cfg:LMConfig):
        super().__init__()
        self.cfg=cfg
        self.tokens=nn.Embedding(cfg.vocab,cfg.width)
        self.positions=nn.Embedding(cfg.context,cfg.width)
        self.blocks=nn.Sequential(*(Block(cfg) for _ in range(cfg.layers)))
        self.norm=nn.LayerNorm(cfg.width)
        self.head=nn.Linear(cfg.width,cfg.vocab,bias=False)
        self.head.weight=self.tokens.weight
        for m in self.modules():
            if isinstance(m,(nn.Linear,nn.Embedding)):
                nn.init.normal_(m.weight,mean=0,std=.02)
                if getattr(m,"bias",None) is not None:nn.init.zeros_(m.bias)
    def forward(self,x,targets=None):
        n=x.size(1)
        if not 1<=n<=self.cfg.context:raise ValueError("Longitud de secuencia inválida")
        z=self.tokens(x)+self.positions(torch.arange(n,device=x.device))
        logits=self.head(self.norm(self.blocks(z)))
        if targets is not None:
            return logits,F.cross_entropy(logits.reshape(-1,self.cfg.vocab),targets.reshape(-1),ignore_index=-100)
        return logits,None
    @torch.inference_mode()
    def generate(self,prefix,max_new=96,temperature=.7,top_k=30,seed=None,repetition_penalty=1.12,no_repeat=3):
        self.eval()
        device=next(self.parameters()).device
        if not prefix or len(prefix)>self.cfg.context:raise ValueError("Contexto inválido")
        seq=torch.tensor([prefix],device=device,dtype=torch.long);output=[]
        rng=torch.Generator(device=device).manual_seed(seed) if seed is not None else None
        for _ in range(max(1,min(256,max_new))):
            logits,_=self(seq[:,-self.cfg.context:])
            scores=logits[0,-1].clone()
            scores[[PAD,BOS,USER,ASSISTANT]]=-torch.inf
            if repetition_penalty>1 and output:
                seen=list(set(output[-64:]))
                scores[seen]=torch.where(scores[seen]>0,scores[seen]/repetition_penalty,scores[seen]*repetition_penalty)
            if no_repeat>=2 and len(output)>=no_repeat-1:
                tail=output[-(no_repeat-1):]
                banned={output[i+no_repeat-1] for i in range(len(output)-no_repeat+1) if output[i:i+no_repeat-1]==tail}
                if banned:scores[list(banned)]=-torch.inf
            if temperature<=0: token=int(scores.argmax())
            else:
                scores,ids=torch.topk(scores/max(.01,temperature),min(max(top_k,1),self.cfg.vocab))
                token=int(ids[torch.multinomial(scores.softmax(-1),1,generator=rng)].item())
            if token==EOS:break
            output.append(token)
            seq=torch.cat([seq,torch.tensor([[token]],device=device)],dim=1)
        return output

def checkpoint(model,tok,path,metadata):
    p=Path(path);p.mkdir(parents=True,exist_ok=True)
    weights={k:v.detach().cpu().contiguous().clone() for k,v in model.state_dict().items()}
    save_file(weights,str(p/"model.safetensors.tmp"));tok.save(str(p/"tokenizer.json.tmp"))
    payload={"format":2,"architecture":asdict(model.cfg),"training":metadata}
    payload["tokenizer_sha256"]=hashlib.sha256((p/"tokenizer.json.tmp").read_bytes()).hexdigest()
    (p/"config.json.tmp").write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n")
    for name in ("tokenizer.json","model.safetensors","config.json"):(p/(name+".tmp")).replace(p/name)
def restore(path,device="cpu"):
    p=Path(path);m=json.loads((p/"config.json").read_text())
    if m.get("format")!=2:raise ValueError("Formato de checkpoint incorrecto")
    if hashlib.sha256((p/"tokenizer.json").read_bytes()).hexdigest()!=m["tokenizer_sha256"]:raise ValueError("Tokenizador no corresponde")
    tok=Tokenizer.from_file(str(p/"tokenizer.json")); cfg=LMConfig(**m["architecture"])
    if tok.get_vocab_size()!=cfg.vocab:raise ValueError("Vocabulario no corresponde")
    model=NexusLM(cfg);weights=load_file(str(p/"model.safetensors"),device="cpu")
    if not torch.equal(weights["head.weight"],weights["tokens.weight"]):raise ValueError("Pesos ligados inconsistentes")
    model.load_state_dict(weights)
    return model.to(device).eval(),tok,m

def conversation(tok,message,history,context):
    chunks=[]
    for i in range(0,len(history)-1,2):
        u,a=history[i:i+2]
        if u.get("role")=="user" and a.get("role")=="assistant" and isinstance(u.get("content"),str) and isinstance(a.get("content"),str):
            chunks.append([USER,*encode(tok,u["content"]),EOS,ASSISTANT,*encode(tok,a["content"]),EOS])
    final=[USER,*encode(tok,message),EOS,ASSISTANT]
    if len(final)+1>context:raise ValueError("Mensaje demasiado largo")
    while 1+sum(map(len,chunks))+len(final)>context:chunks.pop(0)
    return [BOS,*[x for c in chunks for x in c],*final]
