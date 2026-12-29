"""First limited Nexus AI release, all weights and BPE trained from scratch on CPU."""
import argparse,json,time,random
from pathlib import Path
import torch
from nexus_ai.lm import *
from train_lm import read_jsonl, sft_rows
EXTRA=[
(["hola","Hola Nexus","Hola Nexus AI","hey","Buenas","buenas","¡Hola!","Saludos","Qué tal","¿Qué tal?"],"¡Hola! Soy Nexus AI. ¿En qué puedo ayudarte?"),
(["¿Quién eres?","Quien eres","¿Quién es Nexus AI?","Dime quién eres","¿Qué eres?","Hola, ¿quién eres?","¿Con quién hablo?"],"Soy Nexus AI, un modelo experimental entrenado desde cero."),
(["¿Cómo te llamas?","Como te llamas","Dime tu nombre","¿Cuál es tu nombre?","Tu nombre"],"Me llamo Nexus AI."),
(["¿Cómo estás?","Como estas","¿Todo bien?","¿Cómo va todo?"],"Estoy listo para conversar y practicar."),
(["Gracias","Muchas gracias","Te agradezco","Gracias Nexus"],"¡De nada!"),
(["Adiós","Hasta luego","Nos vemos","Chao"],"¡Hasta luego!"),
(["Buenos días","Buen día","Hola, buenos días"],"¡Buenos días!"),
(["Buenas tardes","Hola, buenas tardes"],"¡Buenas tardes!"),
(["Buenas noches","Hola, buenas noches"],"¡Buenas noches!"),
(["¿Puedes equivocarte?","¿Siempre dices la verdad?","¿Eres perfecto?"],"Puedo equivocarme. Soy un modelo experimental."),
(["¿Eres humano?","¿Eres una persona?","¿Eres un robot?"],"No soy una persona. Soy un modelo de inteligencia artificial."),
(["¿Qué puedes hacer?","¿En qué me ayudas?","¿Qué sabes hacer?","¿Qué haces?"],"Puedo responder preguntas sencillas. Todavía estoy aprendiendo."),
(["¿Cómo fuiste creado?","¿Quién te entrenó?","¿Cómo funcionas?"],"Fui entrenado desde cero con ejemplos en español."),
(["¿Qué es Python?","Define Python","Dime qué es Python"],"Python es un lenguaje de programación."),
(["¿Qué es la Luna?","Define la Luna","Dime qué es la Luna"],"Es el satélite natural de la Tierra."),
(["¿Qué es el Sol?","Define el Sol","Dime qué es el Sol"],"Es una estrella que ilumina la Tierra."),
(["¿Qué es un triángulo?","Define triángulo","¿Cuántos lados tiene un triángulo?"],"Un triángulo tiene tres lados."),
(["¿Qué es un cuadrado?","Define cuadrado","¿Cuántos lados tiene un cuadrado?"],"Un cuadrado tiene cuatro lados iguales."),
(["¿Qué es un planeta?","Define planeta"],"Es un cuerpo celeste que orbita una estrella."),
(["¿Qué es el agua?","Define agua"],"El agua está formada por hidrógeno y oxígeno."),
(["¿Qué es la gravedad?","Define gravedad"],"La gravedad atrae los cuerpos con masa."),
(["¿Cuál es la capital de Ecuador?","Capital de Ecuador","¿Capital del Ecuador?"],"La capital de Ecuador es Quito."),
(["¿Qué es una célula?","Define célula"],"Es la unidad básica de los seres vivos."),
(["¿Qué es un algoritmo?","Define algoritmo"],"Es una secuencia de pasos para resolver un problema."),
]
ANCHORS={"Hola","¿Quién eres?","¿Cómo te llamas?","¿Cómo estás?","Gracias","¿Qué es Python?","¿Qué es la Luna?","¿Cuánto es 2 + 3?","¿Cuál es la capital de Ecuador?"}
def main():
    p=argparse.ArgumentParser();p.add_argument("--steps",type=int,default=1800);p.add_argument("--output",default="models/nexus-mini");p.add_argument("--seed",type=int,default=71);a=p.parse_args()
    torch.set_num_threads(4);torch.manual_seed(a.seed);random.seed(a.seed)
    rows={r["user"]:r["assistant"] for r in read_jsonl("data/demo.jsonl")}
    for qs,reply in EXTRA:
        for q in qs:rows[q]=reply
    # Original arithmetic exercises, not a rule-based inference engine.
    for i in range(10):
        for j in range(10):
            rows[f"{i} + {j}"]=str(i+j)
            rows[f"¿Cuánto es {i} más {j}?"]=f"El resultado es {i+j}."
    test=[{"user":q,"assistant":v} for q,v in rows.items() if q not in ANCHORS and int.from_bytes(__import__("hashlib").sha256(q.encode()).digest()[:4],"big")%10==0]
    test_q={r["user"] for r in test}
    train=[{"user":q,"assistant":v} for q,v in rows.items() if q not in test_q]
    tok=train_tokenizer((t for r in train for t in (r["user"],r["assistant"])),768)
    cfg=LMConfig(tok.get_vocab_size(),96,64,4,3,0.0)
    model=NexusLM(cfg);x,y,skip=sft_rows(tok,train,cfg.context);vx,vy,vskip=sft_rows(tok,test,cfg.context)
    optimizer=torch.optim.AdamW(model.parameters(),lr=.0013,weight_decay=.01)
    start=time.monotonic();params=sum(n.numel() for n in model.parameters())
    print("Nexus AI Mini: parámetros",params,"entrenamiento",len(x),"validación",len(vx),flush=True)
    seen=[{"user":q,"assistant":rows[q]} for q in sorted(ANCHORS)]
    def metric():
        model.eval()
        with torch.no_grad():
            losses=[]
            for i in range(0,len(vx),16):
                _,loss=model(vx[i:i+16],vy[i:i+16]);losses.append(loss.item())
        model.train()
        return sum(losses)/len(losses)
    initial=metric();print("Pérdida inicial de validación",initial,flush=True)
    best=-1;best_val=float("inf");out=Path(a.output)
    def report(step):
        model.eval()
        results=[]
        for r in seen:
            reply=decode(tok,model.generate(conversation(tok,r["user"],[],cfg.context),max_new=48,temperature=0)).strip()
            results.append({"prompt":r["user"],"expected":r["assistant"],"response":reply,"exact_seen":reply==r["assistant"]})
        return results
    tokens=0
    for i in range(1,a.steps+1):
        idx=torch.randint(len(x),(12,))
        _,loss=model(x[idx],y[idx])
        optimizer.zero_grad(set_to_none=True);loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.0);optimizer.step()
        tokens+=int((y[idx]!=-100).sum())
        if i%200==0 or i==a.steps:
            v=metric();checks=report(i);score=sum(r["exact_seen"] for r in checks)
            print(f"{i}/{a.steps} train {loss.item():.3f} val {v:.3f} anclas {score}/{len(checks)} segundos {time.monotonic()-start:.1f}",flush=True)
            if score>best or (score==best and v<best_val):
                best=score;best_val=v
                checkpoint(model,tok,out,{"version":"0.1.0-experimental","experimental":True,"random_initialization":True,"parameters":params,"steps":i,"trained_tokens":tokens,"train_records":len(x),"validation_records":len(vx),"validation_loss":v,"initial_validation_loss":initial,"seen_anchor_exact":score,"seen_anchor_total":len(checks),"corpus":"original questions, deterministic arithmetic and conversational examples"})
                (out/"seen-evaluation.json").write_text(json.dumps(checks,ensure_ascii=False,indent=2)+"\n")
            model.train()
    model,tok,m=restore(out)
    held=[]
    for r in test:
        answer=decode(tok,model.generate(conversation(tok,r["user"],[],cfg.context),max_new=48,temperature=0)).strip()
        held.append({"prompt":r["user"],"expected":r["assistant"],"response":answer,"exact":answer==r["assistant"]})
    (out/"heldout-evaluation.json").write_text(json.dumps(held,ensure_ascii=False,indent=2)+"\n")
    print("V0.1: anclas conocidas",best,"/",len(seen),"exactitud fuera del entrenamiento",sum(r["exact"] for r in held),"/",len(held),flush=True)
if __name__=="__main__":main()
