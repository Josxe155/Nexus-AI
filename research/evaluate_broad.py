"""Evaluate selected checkpoint on frozen general, mini, and practical screens."""
import json,sys,re
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
import torch
from nexus_ai.lm import restore,conversation,decode
from evaluate_lm import CASES
torch.set_num_threads(4)
m,t,meta=restore("models/nexus-broad-cpu/selected")
prior=json.loads(Path("models/nexus-mini/heldout-evaluation.json").read_text())
practical=json.loads(Path(sys.argv[1]).read_text())["after"]["practical_holdout"]
def answer(q):return decode(t,m.generate(conversation(t,q,[],m.cfg.context),max_new=80,temperature=0)).strip()
rows=[{"prompt":q,"response":a,"keyword_screen":bool(re.search(pattern,a,re.I))} for q,pattern in CASES for a in [answer(q)]]
historical=[{"prompt":r["prompt"],"expected":r["expected"],"response":a,"exact":a==r["expected"]} for r in prior for a in [answer(r["prompt"])]]
pr=[{"prompt":r["prompt"],"expected":r["expected"],"response":answer(r["prompt"])} for r in practical]
out={"status":"experimental-not-deployed","model":meta,"factual_screen":{"passed":sum(x["keyword_screen"] for x in rows),"total":len(rows),"results":rows},"original_exact":{"passed":sum(x["exact"] for x in historical),"total":len(historical),"results":historical},"practical_holdout":{"total":len(pr),"results":pr},"note":"Keyword matches and exact text are screening metrics, not reliability measures. Compare to independent manual review."}
Path("reports/broad-cpu-2026-12-29.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
print("Factual",out["factual_screen"]["passed"],"/",len(rows),"legacy exact",out["original_exact"]["passed"],"/",len(historical),flush=True)
