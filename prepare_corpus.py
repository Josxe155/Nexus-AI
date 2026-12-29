"""Download bounded samples of openly licensed Spanish corpora; preserve provenance."""
import argparse
import hashlib
import json
import random
import re
from pathlib import Path
import httpx

ENDPOINT="https://datasets-server.huggingface.co/rows"
WIKI="wikimedia/wikipedia"
CHAT="bertin-project/oasst2_es_instruct_hf"
# A conservative research filter, not a guarantee of safety or privacy.
RISK=re.compile(r"(?i)\b(?:suicid\w*|autolesi\w*|terroris\w*|violaci[óo]n|pornograf\w*|pedofil\w*|fabricar\s+(?:una?\s+)?(?:bomba|arma)|contrase[ñn]a|token\s+de\s+acceso|openassistant|chatgpt|openai|anonim\w*)\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:\+?\d[\d ()-]{9,}\d)\b")
def safe(text):
    return isinstance(text,str) and not RISK.search(text)
def pages(client,dataset,config,limit,size,seed):
    def get(offset,n):
        r=client.get(ENDPOINT,params={"dataset":dataset,"config":config,"split":"train","offset":offset,"length":n})
        r.raise_for_status()
        return r.json()
    if not limit: return
    initial=get(0,1); total=int(initial["num_rows_total"])
    # Deterministic, non-overlapping blocks distributed through the dataset.
    chunks=list(range(0,total,size))
    random.Random(seed).shuffle(chunks)
    for offset in chunks[:(limit+size-1)//size]:
        payload=get(offset,min(size,limit))
        for item in payload.get("rows",[]): yield item
        limit-=len(payload.get("rows",[]))
        if limit<=0: break
def main():
    p=argparse.ArgumentParser();p.add_argument("--wiki",type=int,default=500);p.add_argument("--chat",type=int,default=800);p.add_argument("--seed",type=int,default=2026);p.add_argument("--out",default="data/corpus");p.add_argument("--max-chars",type=int,default=6000)
    args=p.parse_args()
    if not 1<=args.wiki<=100000 or not 1<=args.chat<=16200 or not 1000<=args.max_chars<=50000: p.error("Límites de descarga inválidos")
    out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
    manifest={"seed":args.seed,"wiki_source":"https://huggingface.co/datasets/wikimedia/wikipedia","wiki_license":"CC BY-SA 3.0 / GFDL según artículo","wiki_config":"20231101.es","chat_source":"https://huggingface.co/datasets/bertin-project/oasst2_es_instruct_hf","chat_original":"https://huggingface.co/datasets/OpenAssistant/oasst2","chat_license":"Apache-2.0","filter":"research-only, no guarantee"}
    seen=set(); wiki_count=chat_count=0
    with httpx.Client(timeout=90,follow_redirects=True) as client:
        with (out/"wiki.jsonl.tmp").open("w",encoding="utf8") as f,(out/"wiki_sources.jsonl.tmp").open("w",encoding="utf8") as sources:
            for record in pages(client,WIKI,"20231101.es",args.wiki,50,args.seed):
                row=record["row"]; text=" ".join(row["text"].split())[:args.max_chars]
                if len(text)<500:continue
                uid=str(row["id"])
                if uid in seen:continue
                seen.add(uid)
                f.write(json.dumps({"id":uid,"text":text},ensure_ascii=False)+"\n")
                sources.write(json.dumps({"id":uid,"url":row["url"],"title":row["title"],"row_idx":record["row_idx"],"sha256":hashlib.sha256(text.encode()).hexdigest()},ensure_ascii=False)+"\n")
                wiki_count+=1
            print("Documentos Wikipedia:",wiki_count,flush=True)
        seen.clear()
        with (out/"chat.jsonl.tmp").open("w",encoding="utf8") as f,(out/"chat_sources.jsonl.tmp").open("w",encoding="utf8") as sources:
            for record in pages(client,CHAT,"default",args.chat,50,args.seed+1):
                row=record["row"]; messages=row.get("instruction",[])
                # Only a single initial user/assistant pair; no system prompt imported.
                useful=[m for m in messages if m.get("role") in ("user","assistant")]
                if row.get("lang")!="es" or len(useful)<2 or useful[0].get("role")!="user" or useful[1].get("role")!="assistant":continue
                q=useful[0].get("content"); a=useful[1].get("content")
                if not(safe(q) and safe(a)):continue
                q=q.strip();a=a.strip()
                if not 4<=len(q)<=500 or not 5<=len(a)<=1200:continue
                key=hashlib.sha256(q.encode()).hexdigest()
                if key in seen:continue
                seen.add(key)
                f.write(json.dumps({"user":q,"assistant":a},ensure_ascii=False)+"\n")
                sources.write(json.dumps({"prompt_sha256":key,"row_idx":record["row_idx"],"source":row.get("source")},ensure_ascii=False)+"\n")
                chat_count+=1
            print("Diálogos únicos filtrados:",chat_count,flush=True)
    if min(wiki_count,chat_count)<4:raise RuntimeError("Muestra insuficiente; no sustituir corpus anterior")
    for name in ("wiki.jsonl","wiki_sources.jsonl","chat.jsonl","chat_sources.jsonl"):
        (out/(name+".tmp")).replace(out/name)
    manifest.update({"wiki_documents":wiki_count,"chat_pairs":chat_count})
    (out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
if __name__=="__main__":main()
