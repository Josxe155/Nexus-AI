"""Recommended GPU-notebook corpus preparation via official dataset streaming."""
import argparse
import hashlib
import itertools
import json
from pathlib import Path
from datasets import load_dataset
from prepare_corpus import WIKI, CHAT, safe

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--wiki",type=int,default=20000)
    p.add_argument("--chat",type=int,default=12000)
    p.add_argument("--out",default="data/corpus")
    p.add_argument("--seed",type=int,default=2026)
    p.add_argument("--max-chars",type=int,default=10000)
    p.add_argument("--buffer",type=int,default=2000)
    a=p.parse_args()
    if not 1 <= a.wiki <= 100000 or not 1 <= a.chat <= 16200 or a.buffer<1:p.error("Límites inválidos")
    out=Path(a.out);out.mkdir(parents=True,exist_ok=True)
    wiki=load_dataset(WIKI,"20231101.es",split="train",streaming=True).shuffle(seed=a.seed,buffer_size=a.buffer)
    chat=load_dataset(CHAT,"default",split="train",streaming=True).shuffle(seed=a.seed+1,buffer_size=min(a.buffer,1000))
    wiki_count=chat_count=0;seen=set()
    with (out/"wiki.jsonl.tmp").open("w",encoding="utf8") as f,(out/"wiki_sources.jsonl.tmp").open("w",encoding="utf8") as mf:
        for row in itertools.islice(wiki,a.wiki):
            text=" ".join(row["text"].split())[:a.max_chars]
            uid=str(row["id"])
            if len(text)<500 or uid in seen:continue
            seen.add(uid);wiki_count+=1
            f.write(json.dumps({"id":uid,"text":text},ensure_ascii=False)+"\n")
            mf.write(json.dumps({"id":uid,"url":row["url"],"title":row["title"],"sha256":hashlib.sha256(text.encode()).hexdigest()},ensure_ascii=False)+"\n")
            if wiki_count%1000==0:print("Wikipedia:",wiki_count,flush=True)
    seen.clear()
    with (out/"chat.jsonl.tmp").open("w",encoding="utf8") as f,(out/"chat_sources.jsonl.tmp").open("w",encoding="utf8") as mf:
        for row in itertools.islice(chat,a.chat):
            messages=[m for m in row.get("instruction",[]) if m.get("role") in ("user","assistant")]
            if row.get("lang")!="es" or len(messages)<2 or messages[0].get("role")!="user" or messages[1].get("role")!="assistant":continue
            q=messages[0].get("content");r=messages[1].get("content")
            if not(safe(q) and safe(r)):continue
            q=q.strip();r=r.strip();key=hashlib.sha256(q.encode()).hexdigest()
            if key in seen or not 4<=len(q)<=500 or not 5<=len(r)<=1800:continue
            seen.add(key);chat_count+=1
            f.write(json.dumps({"user":q,"assistant":r},ensure_ascii=False)+"\n")
            mf.write(json.dumps({"prompt_sha256":key,"source":row.get("source")},ensure_ascii=False)+"\n")
    if min(wiki_count,chat_count)<4:raise RuntimeError("No se obtuvo corpus suficiente")
    for name in ("wiki.jsonl","wiki_sources.jsonl","chat.jsonl","chat_sources.jsonl"):(out/(name+".tmp")).replace(out/name)
    metadata={"seed":a.seed,"wiki_source":WIKI,"wiki_config":"20231101.es","wiki_license":"CC BY-SA 3.0 / GFDL","wiki_documents":wiki_count,"chat_source":CHAT,"chat_original":"OpenAssistant/oasst2","chat_license":"Apache-2.0","chat_pairs":chat_count}
    (out/"manifest.json").write_text(json.dumps(metadata,ensure_ascii=False,indent=2))
    print(metadata,flush=True)
if __name__=="__main__":main()
