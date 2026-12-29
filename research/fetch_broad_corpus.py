"""Bounded, reproducible public dataset-server sampling with source manifests."""
import json,hashlib,random,subprocess,sys,concurrent.futures
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
from prepare_corpus import ENDPOINT,WIKI,CHAT,safe
OUT=Path("data/corpus-broad");OUT.mkdir(parents=True,exist_ok=True)
seed=2041
def get(ds,config,offset,n):
 args=['curl','-fsS','--max-time','40','--get',ENDPOINT]
 for k,v in {'dataset':ds,'config':config,'split':'train','offset':offset,'length':n}.items():args+=['--data-urlencode',f'{k}={v}']
 return json.loads(subprocess.check_output(args))
def sample(ds,config,limit,seed):
 total=int(get(ds,config,0,1)['num_rows_total']);offs=list(range(0,total,100));random.Random(seed).shuffle(offs)
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
  selected=offs[:(limit+99)//100]
  for i in range(0,len(selected),3):
   # Stop after the first failed batch, respecting server rate limits.
   for page in pool.map(lambda o:get(ds,config,o,min(100,total-o)),selected[i:i+3]):
    yield from page.get('rows',[])
rate_limited_or_failed=False
for ds,config,kind,limit in [(WIKI,'20231101.es','wiki',6000),(CHAT,'default','chat',5000)]:
 count=0;seen=set()
 with (OUT/(kind+'.jsonl')).open('w',encoding='utf8') as f,(OUT/(kind+'_sources.jsonl')).open('w',encoding='utf8') as source:
  def available_rows():
   global rate_limited_or_failed
   try:yield from sample(ds,config,limit,seed+(kind=='chat'))
   except subprocess.CalledProcessError:
    rate_limited_or_failed=True;print('Server request failed; no retry. Corpus is partial.',flush=True)
  for record in available_rows():
   row=record['row']
   if kind=='wiki':
    uid=str(row['id']);txt=' '.join(row['text'].split())[:8000]
    if len(txt)<600 or uid in seen:continue
    seen.add(uid);data={'id':uid,'text':txt};attr={'id':uid,'title':row['title'],'url':row['url'],'row_idx':record['row_idx'],'sha256':hashlib.sha256(txt.encode()).hexdigest()}
   else:
    useful=[m for m in row.get('instruction',[]) if m.get('role') in ('user','assistant')]
    if row.get('lang')!='es' or len(useful)<2 or useful[0].get('role')!='user' or useful[1].get('role')!='assistant':continue
    q,a=useful[0].get('content'),useful[1].get('content')
    if not(safe(q) and safe(a)):continue
    q,a=q.strip(),a.strip();uid=hashlib.sha256(q.encode()).hexdigest()
    if uid in seen or not 4<=len(q)<=500 or not 5<=len(a)<=1200:continue
    seen.add(uid);data={'user':q,'assistant':a};attr={'prompt_sha256':uid,'row_idx':record['row_idx'],'source':row.get('source')}
   f.write(json.dumps(data,ensure_ascii=False)+'\n');source.write(json.dumps(attr,ensure_ascii=False)+'\n');count+=1
   if count%500==0:print(kind,count,flush=True)
 print(kind,'total',count,flush=True)
 if kind=='wiki':wiki_count=count
 else:chat_count=count
 if rate_limited_or_failed and kind=='wiki':
  chat_count=0;break
manifest={'seed':seed,'sampling':'random distributed blocks of 100, bounded requests','wiki_source':WIKI,'wiki_config':'20231101.es','wiki_license':'CC BY-SA 3.0/GFDL','wiki_documents':wiki_count,'chat_source':CHAT,'chat_license':'Apache-2.0','chat_pairs':chat_count,'partial_due_to_request_failure':rate_limited_or_failed}
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
