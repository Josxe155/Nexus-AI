"""Filter held-out question strings and balance SFT with original nonnumeric instructions."""
import sys,json,re,unicodedata,shutil
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
from train_compact_plus import build
from evaluate_lm import CASES
raw=Path("data/corpus-broad");out=Path("data/corpus-broad-filtered");out.mkdir(exist_ok=True)
def norm(s):return re.sub(r'\W+',' ',unicodedata.normalize('NFKC',s).casefold()).strip()
orig=json.loads(Path("models/nexus-mini/heldout-evaluation.json").read_text())
previous=json.loads(Path(sys.argv[1]).read_text())
train,held=build()
frozen={norm(q) for q,_ in CASES}|{norm(r["prompt"]) for r in orig}|{norm(r["prompt"]) for r in previous["after"]["practical_holdout"]}|{norm(r["user"]) for r in held}
rows={}
for r in [json.loads(l) for l in (raw/"chat.jsonl").read_text().splitlines()]:
 if norm(r["user"]) not in frozen:rows[norm(r["user"])]=r
open_count=len(rows)
for r in train:
 if not any(c.isdigit() for c in r["user"]) and norm(r["user"]) not in frozen:rows[norm(r["user"])]=r
for l in Path("research/practical-es.tsv").read_text().splitlines():
 q,a=l.split("\t",1)
 if norm(q) not in frozen:rows[norm(q)]={"user":q,"assistant":a}
for f in ["wiki.jsonl","wiki_sources.jsonl","chat_sources.jsonl"]:shutil.copy2(raw/f,out/f)
(out/"chat.jsonl").write_text(''.join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows.values()))
manifest=json.loads((raw/"manifest.json").read_text());manifest.update({"open_dialogues_after_frozen_exclusion":open_count,"instruction_examples_total":len(rows),"excluded_frozen_normalized_prompts":len(frozen),"original_replay":"train_compact_plus nonnumeric plus practical-es.tsv, exact held-outs omitted"})
(out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
# train_lm adds demo rows independently; pass this empty file so none bypass filtering.
(out/"empty-demo.jsonl").write_text("")
print(manifest,flush=True)
