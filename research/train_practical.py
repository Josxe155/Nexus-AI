"""CPU-only practical instruction replay, independent validation and frozen screens."""
import sys,json,random,time,re
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
import torch
from nexus_ai.lm import restore,checkpoint,conversation,decode
from train_lm import sft_rows
from train_compact_plus import build
from evaluate_lm import CASES
torch.manual_seed(9401);random.seed(9401);torch.set_num_threads(4)
m,t,meta=restore('models/nexus-mobile-plus')
old,valid=build()
prior=json.loads(Path('models/nexus-mini/heldout-evaluation.json').read_text())
frozen={x['prompt'] for x in prior}|{q for q,_ in CASES}|{r['user'] for r in valid}
new=[]
for l in Path('research/practical-es.tsv').read_text().splitlines():
 q,a=l.split('\t',1)
 if q not in frozen and q not in {r['user'] for r in old}:new.append({'user':q,'assistant':a})
rng=random.Random(273);rng.shuffle(new);held,train=new[:16],new[16:]
general=[r for r in old if not any(c.isdigit() for c in r['user'])]
numeric=[r for r in old if any(c.isdigit() for c in r['user'])]
sets=[sft_rows(t,r,m.cfg.context) for r in [general,numeric,train,valid,held]]
def loss_for(s):
 x,y,_=s;v=[]
 with torch.inference_mode():
  for k in range(0,len(x),8):v.append(m(x[k:k+8],y[k:k+8])[1].item())
 return sum(v)/len(v)
def validate():
 m.eval(); z=[loss_for(s) for s in sets[3:]];m.train();return z
def compare(model,tok):
 def answer(q):return decode(tok,model.generate(conversation(tok,q,[],model.cfg.context),max_new=80,temperature=0)).strip()
 screened=[{'prompt':q,'response':a,'pass':bool(re.search(p,a,re.I))} for q,p in CASES for a in [answer(q)]]
 exact=[{'prompt':r['prompt'],'expected':r['expected'],'response':a,'pass':a==r['expected']} for r in prior for a in [answer(r['prompt'])]]
 practical=[{'prompt':r['user'],'expected':r['assistant'],'response':answer(r['user'])} for r in held]
 return {'factual':{'passed':sum(x['pass'] for x in screened),'total':len(screened),'rows':screened},'original_exact':{'passed':sum(x['pass'] for x in exact),'total':len(exact),'rows':exact},'practical_holdout':practical}
base=validate();before=compare(m,t);print('data sizes',[len(s[0]) for s in sets],'baseline',base,'factual',before['factual']['passed'],flush=True)
opt=torch.optim.AdamW(m.parameters(),lr=.00025,weight_decay=.01)
best=float('inf');tokens=0;start=time.monotonic()
for i in range(1,301):
 opt.zero_grad(set_to_none=True)
 for (x,y,_),n,w in zip(sets[:3],[6,2,4],[.55,.10,.35]):
  ix=torch.randint(len(x),(n,));loss=m(x[ix],y[ix])[1];(w*loss).backward();tokens+=int((y[ix]!=-100).sum())
 torch.nn.utils.clip_grad_norm_(m.parameters(),1.0);opt.step()
 if i%50==0:
  v=validate();print(i,v,round(time.monotonic()-start,1),flush=True)
  score=.6*v[0]+.4*v[1]
  if score<best:
   best=score;beststep=i;bestval=v
   checkpoint(m,t,'models/nexus-practical-experimental',{**meta['training'],'version':'practical-experimental','practical_steps':i,'practical_validation':v,'practical_baseline':base,'practical_train':len(train),'practical_holdout':len(held),'trained_tokens':meta['training'].get('trained_tokens',0)+tokens})
m,t,meta=restore('models/nexus-practical-experimental');after=compare(m,t)
report={'model':'mobile-practical-experimental','status':'experimental-not-deployed','cpu_only':True,'parameters':sum(p.numel() for p in m.parameters()),'new_examples':len(new),'train':len(train),'held':len(held),'validation_before':base,'validation_after':bestval,'selected_steps':beststep,'before':before,'after':after,'note':'Exactly reserved prompt strings excluded. Held-out paraphrases can remain semantically similar. Keyword and exact match are preliminary; not a measure of general capability.'}
Path('reports/mobile-practical-2026-12-29.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print('After factual',after['factual']['passed'],'old exact',before['original_exact']['passed'],after['original_exact']['passed'],flush=True)
