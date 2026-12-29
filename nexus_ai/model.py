"""Compact decoder-only autoregressive Transformer, initialized from scratch."""
from dataclasses import asdict, dataclass
import json
from pathlib import Path
import torch
from torch import nn
from torch.nn import functional as F
from safetensors.torch import load_file, save_file

PAD, BOS, EOS, USER, ASSISTANT = 256, 257, 258, 259, 260
VOCAB_SIZE = 261

def encode(text: str) -> list[int]:
    return list(text.encode("utf-8"))

def decode(ids: list[int]) -> str:
    return bytes(x for x in ids if 0 <= x < 256).decode("utf-8", errors="replace")

@dataclass(frozen=True)
class Config:
    context: int = 160
    width: int = 64
    heads: int = 4
    layers: int = 3
    dropout: float = 0.1

    def __post_init__(self):
        if not 16 <= self.context <= 4096 or not 16 <= self.width <= 1024:
            raise ValueError("Contexto o tamaño de modelo inválido")
        if not 1 <= self.heads <= self.width or self.width % self.heads:
            raise ValueError("El ancho debe ser divisible entre las cabezas")
        if not 1 <= self.layers <= 24 or not 0 <= self.dropout < 1:
            raise ValueError("Capas o dropout inválido")

class Attention(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.heads, self.dropout = cfg.heads, cfg.dropout
        self.qkv = nn.Linear(cfg.width, cfg.width * 3, bias=False)
        self.proj = nn.Linear(cfg.width, cfg.width, bias=False)
    def forward(self, x):
        b,t,c = x.shape
        q,k,v = self.qkv(x).reshape(b,t,3,self.heads,c//self.heads).permute(2,0,3,1,4).unbind(0)
        y = F.scaled_dot_product_attention(q,k,v,is_causal=True,dropout_p=self.dropout if self.training else 0)
        return self.proj(y.transpose(1,2).reshape(b,t,c))

class Block(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.norm1, self.norm2 = nn.LayerNorm(cfg.width), nn.LayerNorm(cfg.width)
        self.attention = Attention(cfg)
        self.mlp = nn.Sequential(nn.Linear(cfg.width,cfg.width*4), nn.GELU(), nn.Linear(cfg.width*4,cfg.width))
        self.dropout = nn.Dropout(cfg.dropout)
    def forward(self,x):
        x = x + self.dropout(self.attention(self.norm1(x)))
        return x + self.dropout(self.mlp(self.norm2(x)))

class NexusModel(nn.Module):
    def __init__(self, cfg=Config()):
        super().__init__()
        self.cfg=cfg
        self.tokens=nn.Embedding(VOCAB_SIZE,cfg.width)
        self.positions=nn.Embedding(cfg.context,cfg.width)
        self.blocks=nn.Sequential(*(Block(cfg) for _ in range(cfg.layers)))
        self.norm=nn.LayerNorm(cfg.width)
        self.head=nn.Linear(cfg.width,VOCAB_SIZE,bias=False)
        self.head.weight=self.tokens.weight
        self.apply(self._init)
    @staticmethod
    def _init(m):
        if isinstance(m,(nn.Linear,nn.Embedding)):
            nn.init.normal_(m.weight,mean=0,std=0.02)
            if getattr(m,"bias",None) is not None:
                nn.init.zeros_(m.bias)
    def forward(self, ids, targets=None):
        t=ids.shape[1]
        if t<1 or t>self.cfg.context:
            raise ValueError("Secuencia fuera de la ventana de contexto")
        x=self.tokens(ids)+self.positions(torch.arange(t,device=ids.device))
        logits=self.head(self.norm(self.blocks(x)))
        loss=None if targets is None else F.cross_entropy(logits.reshape(-1,VOCAB_SIZE),targets.reshape(-1),ignore_index=-100)
        return logits,loss
    @torch.inference_mode()
    def generate(self, prefix, max_new=100, temperature=0.0, top_k=30):
        self.eval()
        device=next(self.parameters()).device
        seq=torch.tensor([prefix[-self.cfg.context:]],device=device,dtype=torch.long)
        out=[]
        for _ in range(max(1,min(max_new,self.cfg.context*2))):
            logits,_=self(seq[:,-self.cfg.context:])
            scores=logits[0,-1].clone()
            scores[[PAD,BOS,USER,ASSISTANT]]=-torch.inf
            if temperature <=0:
                token=int(scores.argmax())
            else:
                scores=scores/max(temperature,0.01)
                vals,idx=torch.topk(scores,min(max(top_k,1),VOCAB_SIZE))
                token=int(idx[torch.multinomial(vals.softmax(-1),1)].item())
            if token==EOS: break
            out.append(token)
            seq=torch.cat((seq,torch.tensor([[token]],device=device)),dim=1)
        return out

def save_model(model, directory, info=None):
    p=Path(directory)
    p.mkdir(parents=True,exist_ok=True)
    # Clone tied tensors so a portable SafeTensors file can represent them.
    weights={k:v.detach().cpu().contiguous().clone() for k,v in model.state_dict().items()}
    save_file(weights,str(p/"model.safetensors.tmp"))
    (p/"model.safetensors.tmp").replace(p/"model.safetensors")
    payload={"format":1,"architecture":asdict(model.cfg),"training":info or {}}
    (p/"config.json.tmp").write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    (p/"config.json.tmp").replace(p/"config.json")

def load_model(directory, device="cpu"):
    p=Path(directory)
    metadata=json.loads((p/"config.json").read_text(encoding="utf-8"))
    if metadata.get("format")!=1: raise ValueError("Formato de modelo desconocido")
    model=NexusModel(Config(**metadata["architecture"]))
    weights=load_file(str(p/"model.safetensors"),device="cpu")
    if not torch.equal(weights["head.weight"],weights["tokens.weight"]):
        raise ValueError("Pesos compartidos inconsistentes")
    model.load_state_dict(weights,strict=True)
    return model.to(device).eval(),metadata

def prompt_ids(message, history=()):
    chunks=[BOS]
    for entry in history:
        role=entry.get("role")
        content=entry.get("content")
        if role in ("user","assistant") and isinstance(content,str):
            chunks.extend([USER if role=="user" else ASSISTANT,*encode(content),EOS])
    chunks.extend([USER,*encode(message),EOS,ASSISTANT])
    return chunks
