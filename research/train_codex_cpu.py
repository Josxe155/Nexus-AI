"""Original-data CPU experiment for a small programming model, not a release.

All weights and tokenizer begin randomly initialized / fresh. No network, APIs,
downloaded datasets or pretrained models. Exact prompts are split before fitting
the tokenizer. The final test is generated separately from train/validation.
Code outputs are evaluated by an AST comparison (never executed).
"""
import argparse, ast, json, random, sys, time
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import torch
from nexus_ai.lm import LMConfig, NexusLM, train_tokenizer, checkpoint, restore, conversation, decode
from train_lm import sft_rows

# Original examples authored for this experiment, not model-generated labels.
CONCEPTS = [
    ("Python","Python es un lenguaje de programación de propósito general."),
    ("JavaScript","JavaScript es un lenguaje de programación usado en la web y en servidores."),
    ("HTML","HTML es el lenguaje de marcado que estructura una página web."),
    ("CSS","CSS define los estilos visuales de un documento web."),
    ("un algoritmo","Un algoritmo es una secuencia finita de pasos para resolver un problema."),
    ("una variable","Una variable es un nombre que hace referencia a un valor."),
    ("una función","Una función es un bloque reutilizable de código que puede recibir argumentos y devolver un resultado."),
    ("una lista","Una lista es una colección ordenada de elementos."),
    ("un diccionario","Un diccionario asocia claves con valores."),
    ("un bucle","Un bucle permite repetir instrucciones mientras se cumple una condición."),
    ("un condicional","Un condicional ejecuta instrucciones según una condición."),
    ("un módulo","Un módulo permite agrupar y reutilizar código."),
    ("una excepción","Una excepción indica un error o una situación que interrumpe el flujo normal."),
    ("una clase","Una clase define la estructura y comportamiento de sus objetos."),
    ("un objeto","Un objeto es una instancia de una clase."),
    ("Git","Git es un sistema de control de versiones distribuido."),
    ("JSON","JSON es un formato de texto para representar datos estructurados."),
    ("una API","Una API define cómo interactúan distintos componentes de software."),
    ("un comentario","Un comentario documenta código sin formar parte de las instrucciones ejecutadas."),
    ("una cadena","Una cadena es una secuencia de caracteres."),
    ("una prueba unitaria","Una prueba unitaria comprueba el comportamiento de una pequeña parte del programa."),
    ("un error de sintaxis","Un error de sintaxis ocurre cuando el código incumple las reglas gramaticales del lenguaje."),
    ("un depurador","Un depurador permite inspeccionar la ejecución de un programa para localizar fallos."),
    ("la recursividad","La recursividad consiste en que una función se llama a sí misma, con una condición de salida."),
    ("la documentación","La documentación explica cómo funciona o se utiliza un programa."),
    ("un repositorio","Un repositorio almacena archivos y, normalmente, su historial de versiones."),
    ("un archivo","Un archivo es un conjunto de datos almacenado bajo un nombre."),
    ("una expresión booleana","Una expresión booleana produce un valor verdadero o falso."),
    ("un número entero","Un número entero representa una cantidad sin parte fraccionaria."),
    ("una constante","Una constante es un valor que se mantiene fijo.")
]
# Function template families. Placeholder is a function name, not executable input.
FAMILIES = [
    ("sumar dos números", "def {name}(a, b):\n    return a + b"),
    ("restar dos números", "def {name}(a, b):\n    return a - b"),
    ("multiplicar dos números", "def {name}(a, b):\n    return a * b"),
    ("obtener el cuadrado de un número", "def {name}(n):\n    return n * n"),
    ("obtener el doble de un número", "def {name}(n):\n    return 2 * n"),
    ("saber si un número es par", "def {name}(n):\n    return n % 2 == 0"),
    ("obtener el mayor de dos números", "def {name}(a, b):\n    return max(a, b)"),
    ("obtener el menor de dos números", "def {name}(a, b):\n    return min(a, b)"),
    ("contar caracteres de un texto", "def {name}(texto):\n    return len(texto)"),
    ("convertir texto a mayúsculas", "def {name}(texto):\n    return texto.upper()"),
    ("convertir texto a minúsculas", "def {name}(texto):\n    return texto.lower()"),
    ("invertir un texto", "def {name}(texto):\n    return texto[::-1]"),
    ("sumar los elementos de una lista", "def {name}(valores):\n    return sum(valores)"),
    ("ordenar una lista de números", "def {name}(valores):\n    return sorted(valores)"),
    ("obtener la longitud de una lista", "def {name}(valores):\n    return len(valores)"),
    ("saber si un texto está vacío", "def {name}(texto):\n    return texto == ''"),
    ("convertir Celsius a Fahrenheit", "def {name}(c):\n    return c * 9 / 5 + 32"),
    ("calcular el área de un rectángulo", "def {name}(a, b):\n    return a * b"),
    ("obtener el promedio de dos números", "def {name}(a, b):\n    return (a + b) / 2"),
    ("comprobar si un número es positivo", "def {name}(n):\n    return n > 0"),
]
TRAIN_WORDINGS = [
    "¿Qué es {concept}?", "Define {concept}.", "Dime qué significa {concept}.",
    "Explica {concept} de forma sencilla.", "Dame la definición de {concept}.",
    "¿Qué significa {concept}?", "Describe {concept}.",
    "¿A qué se refiere {concept} en programación?"
]
CODE_WORDINGS = [
    "Escribe una función Python llamada {name} para {task}.",
    "Función {name} en Python para {task}.",
    "Código Python: define {name} para {task}.",
    "Crea en Python {name} para {task}.",
    "¿Cómo hago una función {name} en Python para {task}?",
]
TRAIN_NAMES = ["f","funcion","resolver","operacion","calcular","prueba","resultado"]
def examples():
    train=[]; val=[]; tests=[]
    def record(q,a,kind="concepto",group="paráfrasis"):
        return {"user":q,"assistant":a,"kind":kind,"group":group}
    for c,a in CONCEPTS:
        train += [record(t.format(concept=c),a) for t in TRAIN_WORDINGS]
        val.append(record(f"Dame una explicación breve de {c}.",a))
        tests.append(record(f"En informática, ¿qué quiere decir {c}?",a))
    for task,template in FAMILIES:
        for name in TRAIN_NAMES:
            a=template.format(name=name)
            train += [record(t.format(task=task,name=name),a,"código") for t in CODE_WORDINGS]
        name=TRAIN_NAMES[0]
        val.append(record(f"Necesito {name}, una función Python que permita {task}.",template.format(name=name),"código"))
        tests.append(record(f"Necesito una función de Python con nombre {name} cuya tarea sea {task}.",template.format(name=name),"código"))
        # Names completely absent from training prompts and expected output for this family.
        name="accion"
        tests.append(record(f"Escribe una función Python llamada {name} para {task}.",template.format(name=name),"código","nombre nuevo"))
    keys=[{r["user"].casefold().strip() for r in split} for split in (train,val,tests)]
    assert all(len(k)==len(s) for k,s in zip(keys,(train,val,tests)))
    assert all(not keys[i]&keys[j] for i,j in ((0,1),(0,2),(1,2)))
    return train,val,tests

def canonical_ast(code):
    try:
        return ast.dump(ast.parse(code.strip()),include_attributes=False)
    except (SyntaxError,ValueError,MemoryError):
        return None
def assess(model,tok,test):
    rows=[]
    for r in test:
        try:
            answer=decode(tok,model.generate(conversation(tok,r["user"],[],model.cfg.context),max_new=80,temperature=0)).strip()
        except ValueError as e:
            answer="";error=str(e)
        else:
            error=None
        if r["kind"]=="código":
            result=canonical_ast(answer)
            exact=result is not None and result==canonical_ast(r["assistant"])
            valid=result is not None and bool(answer)
        else:
            exact=answer.casefold().strip().rstrip(".")==r["assistant"].casefold().strip().rstrip(".")
            valid=None
        rows.append({**r,"response":answer,"exact":exact,"valid_python_syntax":valid,"error":error})
    return rows
def counts(rows):
    return {
        group:{"exact":sum(r["exact"] for r in sub),"total":len(sub)}
        for group,sub in [
            ("todos",rows),
            ("conceptos",[r for r in rows if r["kind"]=="concepto"]),
            ("código paráfrasis",[r for r in rows if r["kind"]=="código" and r["group"]=="paráfrasis"]),
            ("código nombre nuevo",[r for r in rows if r["kind"]=="código" and r["group"]=="nombre nuevo"])
        ]}
def main():
    p=argparse.ArgumentParser();p.add_argument("--steps",type=int,default=700)
    p.add_argument("--threads",type=int,default=4);p.add_argument("--batch",type=int,default=12)
    p.add_argument("--output",default=str(ROOT/"runs/codex-cpu"));a=p.parse_args()
    random.seed(73);torch.manual_seed(73);torch.set_num_threads(a.threads)
    train,val,tests=examples();out=Path(a.output);out.mkdir(parents=True,exist_ok=True)
    tok=train_tokenizer((s for row in train for s in (row["user"],row["assistant"])),1024)
    model=NexusLM(LMConfig(tok.get_vocab_size(),96,64,4,3,0.0))
    x,y,skip=sft_rows(tok,train,model.cfg.context);vx,vy,vskip=sft_rows(tok,val,model.cfg.context)
    assert not(skip or vskip)
    opt=torch.optim.AdamW(model.parameters(),lr=.0015,weight_decay=.01);start=time.monotonic();best=float("inf");tokens=0
    def validation():
        model.eval();tot=n=0
        with torch.inference_mode():
            for i in range(0,len(vx),16):
                _,loss=model(vx[i:i+16],vy[i:i+16]); count=int((vy[i:i+16]!=-100).sum());tot+=count*loss.item();n+=count
        model.train();return tot/n
    initial=validation();params=sum(x.numel() for x in model.parameters())
    print(f"CPU aleatorio: {params:,} parámetros, {len(train)} train/{len(val)} val/{len(tests)} test; pérdida inicial {initial:.4f}",flush=True)
    for step in range(1,a.steps+1):
        idx=torch.randint(len(x),(a.batch,));_,loss=model(x[idx],y[idx]);opt.zero_grad(set_to_none=True);loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.0);opt.step();tokens+=int((y[idx]!=-100).sum())
        if step%100==0 or step==a.steps:
            value=validation();print(f"{step}/{a.steps}: val {value:.4f}, segundos {time.monotonic()-start:.1f}",flush=True)
            if value<best:
                best=value
                checkpoint(model,tok,out/"selected",{"version":"codex-cpu-research","experimental":True,"random_initialization":True,"parameters":params,"steps":step,"train_records":len(train),"validation_records":len(val),"test_records":len(tests),"initial_validation_loss":initial,"validation_loss":best,"trained_tokens":tokens,"corpus":"original Spanish code examples","release_gate":False})
    # Test is evaluated only after selecting by validation loss, never on train.
    model,tok,meta=restore(out/"selected")
    mini,mini_tok,_=restore(ROOT/"models/nexus-mini")
    candidate=assess(model,tok,tests);baseline=assess(mini,mini_tok,tests)
    scores=counts(candidate);old=counts(baseline)
    # Conservative narrow candidate threshold, not an automatic deployment gate.
    passed=scores["conceptos"]["exact"]>=24 and scores["código paráfrasis"]["exact"]>=16 and scores["código nombre nuevo"]["exact"]>=14
    result={"random_init":True,"cpu_only":True,"metadata":meta,"candidate":scores,"mini":old,
            "narrow_threshold_pass":passed,"release_gate":False,"note":"AST estructural/exactitud textual, no ejecución de código. Incluso un resultado alto sería solo un candidato especializado, no un modelo general ni aprobación para publicar.",
            "test_candidate":candidate,"test_mini":baseline}
    (out/"evaluation.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({"candidate":scores,"mini":old,"narrow_threshold_pass":passed,"release_gate":False},ensure_ascii=False),flush=True)
if __name__=="__main__":main()
