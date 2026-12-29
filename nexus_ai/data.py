"""JSONL dialogues: one user/assistant pair per line, no private data."""
import json
import random
from pathlib import Path
import torch
from .model import BOS, EOS, USER, ASSISTANT, PAD, encode

def read_records(path):
    records=[]
    for number,line in enumerate(Path(path).read_text(encoding="utf-8").splitlines(),1):
        if not line.strip(): continue
        row=json.loads(line)
        if not isinstance(row,dict) or any(not isinstance(row.get(k),str) or not row[k].strip() for k in ("user","assistant")):
            raise ValueError(f"Registro inválido en línea {number}")
        row={key:row[key].strip() for key in ("user","assistant")}
        if row not in records: records.append(row)
    if len(records)<4: raise ValueError("Se necesitan al menos cuatro pares únicos")
    return records

def split_records(records,seed=42):
    # Keep identical prompts within the same partition.
    keys=list(dict.fromkeys(row["user"] for row in records))
    if len(keys)<4: raise ValueError("Se necesitan al menos cuatro preguntas distintas")
    random.Random(seed).shuffle(keys)
    validation=set(keys[:max(1,len(keys)//5)])
    return [x for x in records if x["user"] not in validation],[x for x in records if x["user"] in validation]

def pair_tensor(row,context):
    question=encode(row["user"])
    answer=encode(row["assistant"])
    if len(question)+len(answer)+4>context:
        # Do not silently train incomplete answers or split UTF-8.
        raise ValueError(f"Par demasiado largo para contexto {context}; use mayor contexto")
    prefix=[BOS,USER,*question,EOS,ASSISTANT]
    seq=prefix+answer+[EOS]
    x=seq[:-1]; y=seq[1:]
    y[:len(prefix)-1]=[-100]*(len(prefix)-1)
    pads=context-len(x)
    return torch.tensor(x+[PAD]*pads),torch.tensor(y+[-100]*pads)

def tensorize(records,context):
    x,y=zip(*(pair_tensor(r,context) for r in records))
    return torch.stack(x),torch.stack(y)
