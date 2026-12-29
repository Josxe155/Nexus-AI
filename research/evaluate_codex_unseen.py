"""Additional unseen-operation screen for the local Codex CPU candidate.

No generated code is executed. Entire semantic families were absent from the
training data; this is a stricter screen than paraphrasing known task families.
"""
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import torch
from nexus_ai.lm import restore
from train_codex_cpu import assess
EXAMPLES=[
("calcular el resto de dividir dos números","def f(a, b):\n    return a % b"),
("obtener el valor absoluto de un número","def f(n):\n    return abs(n)"),
("contar cuántas veces aparece una palabra en una lista","def f(valores, palabra):\n    return valores.count(palabra)"),
("eliminar espacios del comienzo y final de un texto","def f(texto):\n    return texto.strip()"),
("obtener el último elemento de una lista","def f(valores):\n    return valores[-1]"),
("calcular el cubo de un número","def f(n):\n    return n ** 3"),
("convertir un texto a entero","def f(texto):\n    return int(texto)"),
("determinar si dos valores son iguales","def f(a, b):\n    return a == b"),
("obtener el producto de tres números","def f(a, b, c):\n    return a * b * c"),
("ordenar una lista de mayor a menor","def f(valores):\n    return sorted(valores, reverse=True)")
]
def main():
    torch.set_num_threads(4)
    rows=[{"user":f"Escribe una función Python llamada f para {q}.","assistant":a,"kind":"código","group":"tarea nueva"} for q,a in EXAMPLES]
    from train_codex_cpu import examples
    train,val,test=examples()
    assert not {r["user"] for r in rows}&{r["user"] for r in train+val+test}
    model,tok,_=restore(ROOT/"runs/codex-cpu/selected")
    mini,mini_tok,_=restore(ROOT/"models/nexus-mini")
    candidate=assess(model,tok,rows);baseline=assess(mini,mini_tok,rows)
    payload={"candidate_exact":sum(r["exact"] for r in candidate),"mini_exact":sum(r["exact"] for r in baseline),"total":len(rows),"candidate":candidate,"mini":baseline}
    dest=ROOT/"runs/codex-cpu/unseen-operations-evaluation.json";dest.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n");print(payload["candidate_exact"],"/",len(rows),"vs Mini",payload["mini_exact"],"/",len(rows))
if __name__=="__main__":main()
