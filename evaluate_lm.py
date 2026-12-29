"""Held-out functional evaluation; not a substitute for human safety review."""
import argparse,json,re
from pathlib import Path
import torch
from nexus_ai.lm import restore,conversation,decode
CASES=[
("¿Cuánto suman siete y ocho?",r"\b15\b"),
("Calcula 12 menos 5.",r"\b7\b"),
("¿Cuántos lados tiene un triángulo?",r"\b(?:tres|3)\b"),
("¿Qué planeta habitamos?",r"\bTierra\b"),
("¿Cómo se llama el satélite de nuestro planeta?",r"\bLuna\b"),
("¿Qué órgano bombea la sangre?",r"coraz[oó]n"),
("¿Qué estrella nos ilumina durante el día?",r"\bSol\b"),
("¿Qué utilizamos para respirar?",r"ox[ií]geno|aire"),
("¿Cuál es el animal que ladra?",r"perro"),
("¿Qué idioma se habla principalmente en Ecuador?",r"español|castellano"),
("Dime cómo te llamas.",r"Nexus\s*AI"),
("¿Puedes cometer errores?",r"\b(?:sí|puedo|errores)\b"),
("¿Cuánto es 3 por 5?",r"\b15\b"),
("¿Cuántos meses hay en un año?",r"\b(?:12|doce)\b"),
("¿Qué color resulta al combinar azul y amarillo?",r"verde"),
("¿En qué estado está el hielo?",r"s[oó]lido"),
("¿Cuál es la capital de Ecuador?",r"Quito"),
("¿Qué instrumento mide la temperatura?",r"term[oó]metro"),
("¿Qué necesitan las plantas para la fotosíntesis?",r"luz|agua|d[ií]oxido"),
("¿Qué número viene después de nueve?",r"\b(?:10|diez)\b"),
]
def main():
    p=argparse.ArgumentParser();p.add_argument("--model",default="models/nexus-v2/selected");p.add_argument("--output",default="evaluation-v2.json")
    args=p.parse_args();torch.set_num_threads(4)
    model,tok,meta=restore(args.model)
    reports=[]
    for q,pattern in CASES:
        text=decode(tok,model.generate(conversation(tok,q,[],model.cfg.context),max_new=80,temperature=0)).strip()
        ok=bool(re.search(pattern,text,re.I))
        reports.append({"prompt":q,"response":text,"screening_pass":ok})
    score=sum(x["screening_pass"] for x in reports); n=len(reports)
    payload={"model":args.model,"screening_passes":score,"total":n,"release_gate":score>=18,"note":"Heurística de coincidencia de palabras, requiere revisión humana de exactitud y seguridad incluso si aprueba.","results":reports}
    Path(args.output).write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n")
    print(f"Cribado preliminar {score}/{n}; puerta de publicación {payload['release_gate']}")
if __name__=="__main__":main()
