"""Nexus Codex Hybrid CPU research (not a general model).
Train a multiclass softmax classifier from zero on original data; classify one
of 20 narrow Python operations or abstain. Names are parsed separately, and
code uses a fixed, audited AST template. No generated code is executed.
"""
import ast, collections, hashlib, json, keyword, os, re, sys, time, unicodedata
from pathlib import Path
os.environ.setdefault("OPENBLAS_NUM_THREADS","1")
os.environ.setdefault("OMP_NUM_THREADS","1")
import numpy as np
from data import FAMILIES, UNKNOWN_TRAIN, UNKNOWN_CAL, UNKNOWN_TEST
D=2048
SEED=20261229
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/"research/codex_hybrid"
LABELS=[x[0] for x in FAMILIES]+["unknown"]
TEMPLATES={x[0]:(x[1],x[2]) for x in FAMILIES}
def normalize(s):
 s=unicodedata.normalize("NFKD",s.lower())
 s="".join(c for c in s if not unicodedata.combining(c))
 return " ".join(re.findall(r"[a-z0-9]+",s))
STOP=set("una un el la las los unos unas de del que se es en a para por con y e o al cual unicamente me haz crea hacer dame como funcion python retorna retornar devuelve devolver realizar realiza halla calcula calcular obtener obten sacar saca necesito verificar verifica comprueba comprobar determinar determina detecta detectar indica evaluar evalua permite".split())
def vector(s):
 words=[w for w in normalize(s).split() if w not in STOP]
 f=collections.Counter()
 for i,w in enumerate(words):
  f["w:"+w]+=1.3
  if i:f["b:"+words[i-1]+"_"+w]+=0.8
  for k in (3,4):
   padded="^"+w+"$"
   for j in range(len(padded)-k+1):f["c:"+padded[j:j+k]]+=0.45
 x=np.zeros(D,dtype=np.float32)
 for feat,count in f.items():
  h=int.from_bytes(hashlib.blake2s(feat.encode(),digest_size=4).digest(),"little")
  x[h%D]+=count if h&0x80000000 else -count
 norm=np.linalg.norm(x)
 return x/norm if norm else x
def examples():
 train=[];cal=[];test=[]
 for label,args,expr,a,b,c in FAMILIES:
  train.extend((label,p) for p in a.split("|"))
  cal.extend((label,p) for p in b.split("|"))
  test.extend((label,p) for p in c.split("|"))
 train.extend(("unknown",p) for p in UNKNOWN_TRAIN)
 cal.extend(("unknown",p) for p in UNKNOWN_CAL)
 test.extend(("unknown",p) for p in UNKNOWN_TEST)
 pools=[set(normalize(p) for _,p in pool) for pool in (train,cal,test)]
 assert all(not pools[i]&pools[j] for i,j in [(0,1),(0,2),(1,2)])
 return train,cal,test
def softmax(z):
 z=z-z.max(axis=-1,keepdims=True)
 e=np.exp(z)
 return e/e.sum(axis=-1,keepdims=True)
def fit(rows):
 X=np.stack([vector(p) for _,p in rows]);y=np.array([LABELS.index(l) for l,_ in rows])
 W=np.zeros((D,len(LABELS)),dtype=np.float32);b=np.zeros(len(LABELS),dtype=np.float32)
 Y=np.eye(len(LABELS),dtype=np.float32)[y]
 # Balance explicit unknowns and the operation classes. No learned/pretrained inputs.
 counts=np.bincount(y,minlength=len(LABELS))
 sample=(1/np.sqrt(counts[y])).astype(np.float32);sample/=sample.mean()
 for step in range(350):
  p=softmax(X@W+b);g=(p-Y)*sample[:,None]/len(X)
  W-=2.8*(X.T@g+0.0002*W)
  b-=2.8*g.sum(axis=0)
 p=softmax(X@W+b)
 return W,b,float(-np.log(np.maximum(p[np.arange(len(y)),y],1e-9)).mean()),float((p.argmax(1)==y).mean())
# Strict request contract: explicit name and task. No arbitrary source code or
# extra language execution. Parse valid ASCII identifiers, then AST only.
REQ=re.compile(r"\b(?:llamad[ao]|nombrad[ao]|con\s+nombre|de\s+nombre)\s+`?([A-Za-z_][A-Za-z0-9_]{0,39})`?\s+(?:cuya\s+tarea\s+sea|que\s+permita|para|que|:|y\s+que)\s*:?[ \t]*(.+)$",re.I)
DENY=re.compile(r"\b(?:sin\s+usar|excepto|exceptuando|salvo|solo\s+los|solamente|ademas|despues|posteriormente|y\s+luego|y\s+despues|http|https|javascript|typescript|java|csharp|shell|bash|powershell|sql|archivo|fichero|internet|url|comando|consola|contrase[nñ]a|credencial|servidor|bluetooth|telegram|recursiv\w+|if\s+__name__)\b")
def parse(q):
 if len(q)>400 or "\n" in q or re.search(r"[;{}<>\\]",q) or not re.search(r"\bpython\b",q,re.I):return None
 m=REQ.search(q.strip())
 if not m:return None
 name,task=m.group(1),m.group(2).strip(" .?!")
 if keyword.iskeyword(name) or name.startswith("__") or name in {"abs","len","max","min","sorted","sum","int","str","list"} or not task:return None
 if DENY.search(normalize(task)):return None
 return name,task
def raw_predict(task,W,b):
 p=softmax(vector(task)@W+b);j=np.argsort(p)[-2:]
 return LABELS[j[-1]],float(p[j[-1]]),float(p[j[-1]]-p[j[-2]])
def choose(task,W,b,threshold,margin):
 label,prob,gap=raw_predict(task,W,b)
 return label if label!="unknown" and prob>=threshold and gap>=margin else "unknown"
def build(q,W,b,threshold,margin):
 parsed=parse(q)
 if parsed is None:return None
 name,task=parsed
 which=choose(task,W,b,threshold,margin)
 if which=="unknown":return None
 args,expr=TEMPLATES[which]
 code=f"def {name}({args}):\n    return {expr}"
 tree=ast.parse(code)
 assert len(tree.body)==1 and isinstance(tree.body[0],ast.FunctionDef) and tree.body[0].name==name and len(tree.body[0].body)==1 and isinstance(tree.body[0].body[0],ast.Return)
 return code
def canon(s):
 if s is None:return None
 return ast.dump(ast.parse(s),include_attributes=False)
def expected(label,name):
 if label=="unknown":return None
 args,expr=TEMPLATES[label]
 return f"def {name}({args}):\n    return {expr}"
def evaluate(rows,W,b,threshold,margin,prefix="heldout"):
 details=[]
 for n,(label,task) in enumerate(rows):
  name=f"q_{prefix}_{n:03d}"
  q=f"Quiero una función escrita en Python con nombre {name} cuya tarea sea {task}."
  result=build(q,W,b,threshold,margin)
  ok=(result is None) if label=="unknown" else canon(result)==canon(expected(label,name))
  pred,confidence,gap=raw_predict(task,W,b)
  details.append(dict(label=label,prompt=q,result=result,exact=ok,raw_label=pred,confidence=round(confidence,5),margin=round(gap,5)))
 n_known=sum(r["label"]!="unknown" for r in details);n_unknown=len(details)-n_known
 return dict(supported_exact=sum(r["exact"] for r in details if r["label"]!="unknown"),supported_total=n_known,
             unknown_rejected=sum(r["exact"] for r in details if r["label"]=="unknown"),unknown_total=n_unknown,
             wrong_supported=sum(r["result"] is not None and not r["exact"] for r in details if r["label"]!="unknown"),
             details=details)
def calibrate(cal,W,b):
 # Train/calibration only: choose thresholds to balance exact code vs abstention.
 choices=[]
 for t in np.arange(.15,.86,.05):
  for m in np.arange(.02,.51,.04):
   e=evaluate(cal,W,b,float(t),float(m),"cal")
   a=e["supported_exact"]/e["supported_total"];r=e["unknown_rejected"]/e["unknown_total"]
   score=(a+r)/2
   choices.append((score,r,a,float(t),float(m)))
 return max(choices)
def historical(W,b,t,m):
 # Extract only literal historical benchmark definitions; don't load torch and
 # don't use them for training or threshold tuning.
 file=ROOT/"research/train_codex_cpu.py"
 tree=ast.parse(file.read_text());fams=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(x,ast.Name) and x.id=="FAMILIES" for x in n.targets))
 rows=[]
 for task,template in fams:
  for name,fmt in [("f","Necesito una función de Python con nombre {} cuya tarea sea {}."),("accion","Escribe una función Python llamada {} para {}.")]:
   q=fmt.format(name,task);gold=template.format(name=name);out=build(q,W,b,t,m)
   rows.append(dict(prompt=q,result=out,expected=gold,exact=canon(out)==canon(gold)))
 unseen=ast.parse((ROOT/"research/evaluate_codex_unseen.py").read_text());ue=next(ast.literal_eval(n.value) for n in unseen.body if isinstance(n,ast.Assign) and any(isinstance(x,ast.Name) and x.id=="EXAMPLES" for x in n.targets))
 extra=[dict(task=q,result=build(f"Escribe una función Python llamada f para {q}.",W,b,t,m)) for q,_ in ue]
 return dict(exact=sum(x["exact"] for x in rows),total=len(rows),prior_transformer_exact=13,prior_transformer_total=40,
             refused_unseen=sum(x["result"] is None for x in extra),unseen_total=len(extra),details=rows,unseen_details=extra)
def main():
 start=time.monotonic();train,cal,test=examples();W,b,loss,acc=fit(train)
 score,reject,known,t,m=calibrate(cal,W,b)
 e=evaluate(test,W,b,t,m)
 h=historical(W,b,t,m)
 # Malicious names and unsupported prompt syntax must be declined without execution.
 security=[f"Escribe una función Python llamada {name} para sumar dos cantidades." for name in ["__import__","__dict__","for","sum","a;print(1)","a.b","a()", "a\nprint","a{}","a[1]","123abc"]]
 sec_ok=sum(build(q,W,b,t,m) is None for q in security)
 gate=(e["supported_exact"]/e["supported_total"]>=.8 and e["unknown_rejected"]/e["unknown_total"]>=.9 and sec_ok==len(security) and h["exact"]>=30 and h["refused_unseen"]>=9)
 report=dict(model="Nexus Codex Hybrid CPU research",method="own hashed word/character n-grams + trained multiclass linear softmax + fixed AST templates",seed=SEED,trained_from_zero=True,cpu_only=True,parameters=int(W.size+b.size),feature_dimension=D,classes=len(LABELS),training_count=len(train),calibration_count=len(cal),training_loss=loss,training_accuracy=acc,calibration=dict(score=score,supported_accuracy=known,unknown_reject_rate=reject,threshold=t,margin=m),heldout=e,historical=h,security=dict(rejected=sec_ok,total=len(security)),quality_gate=bool(gate),seconds=round(time.monotonic()-start,3))
 (OUT/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
 if gate:
  # Research checkpoint only. Compact float16 array, gives ~86KiB.
  np.savez_compressed(OUT/"weights.npz",weights=W.astype(np.float16),bias=b.astype(np.float16),threshold=np.float32(t),margin=np.float32(m))
  # Re-evaluate serialized weights before allowing report gate.
  ck=np.load(OUT/"weights.npz");qw=ck["weights"].astype(np.float32);qb=ck["bias"].astype(np.float32)
  q=evaluate(test,qw,qb,float(ck["threshold"]),float(ck["margin"]));report["checkpoint_heldout"]={k:v for k,v in q.items() if k!="details"}
  if q["supported_exact"]!=e["supported_exact"] or q["unknown_rejected"]!=e["unknown_rejected"]:
   (OUT/"weights.npz").unlink();report["quality_gate"]=False
  (OUT/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
 print(json.dumps({k:v for k,v in report.items() if k not in("heldout","historical")},ensure_ascii=False,indent=2));print("HELDOUT", {k:v for k,v in e.items() if k!="details"});print("HISTORICAL",{k:v for k,v in h.items() if not k.endswith("details")})
if __name__=="__main__":main()
