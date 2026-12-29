"""Instruction polish for the original Nexus AI checkpoint. Entirely CPU; no external models or APIs."""
import argparse, hashlib, json, random, os, time
from pathlib import Path
import torch
from nexus_ai.lm import restore, checkpoint, conversation, decode
from train_lm import read_jsonl, sft_rows
from train_mini import EXTRA, ANCHORS
from evaluate_lm import CASES

# Independently authored short definitions. Alternate phrasings are used for training,
# and exact held-out prompts are excluded. The text is not a retrieval database at inference.
FACTS = [
("la fotosíntesis","Es el proceso por el que las plantas usan la luz para producir azúcares y liberar oxígeno."),
("la evaporación","Es el paso de un líquido al estado gaseoso."),
("la condensación","Es el cambio de gas a líquido al enfriarse."),
("la energía","Es la capacidad de producir cambios o realizar trabajo."),
("una célula","Es la unidad básica de los seres vivos."),
("el ADN","Es la molécula que contiene información genética."),
("la mitosis","Es una división celular que produce dos células hijas con el mismo material genético."),
("la gravedad","Es la atracción entre cuerpos con masa."),
("la materia","Es todo lo que tiene masa y ocupa espacio."),
("el átomo","Es la unidad fundamental de un elemento químico."),
("una molécula","Es un conjunto de átomos unidos químicamente."),
("el oxígeno","Es un elemento químico esencial para la respiración de muchos seres vivos."),
("el agua","Es una sustancia formada por dos átomos de hidrógeno y uno de oxígeno."),
("el carbono","Es un elemento químico presente en todos los organismos vivos."),
("la Luna","Es el satélite natural de la Tierra."),
("el Sol","Es la estrella que se encuentra en el centro del sistema solar."),
("la Tierra","Es el planeta donde vivimos."),
("Marte","Es el cuarto planeta del sistema solar."),
("el sistema solar","Es el Sol y los cuerpos que orbitan alrededor de él."),
("un eclipse","Ocurre cuando un cuerpo celeste bloquea total o parcialmente la luz de otro."),
("el clima","Es el conjunto de condiciones atmosféricas habituales de una región durante muchos años."),
("un ecosistema","Es el conjunto de seres vivos y el ambiente con el que interactúan."),
("la biodiversidad","Es la variedad de seres vivos de un lugar o del planeta."),
("el reciclaje","Es transformar residuos en materiales que pueden reutilizarse."),
("un volcán","Es una abertura por la que pueden salir magma, gases y otros materiales del interior de la Tierra."),
("un terremoto","Es una vibración del suelo causada por la liberación de energía en la corteza terrestre."),
("una fracción","Representa una parte de un todo o el cociente de dos números."),
("un porcentaje","Representa una cantidad de cada cien."),
("un número primo","Es un número natural mayor que uno con exactamente dos divisores positivos."),
("un número par","Es un número entero divisible entre dos."),
("un triángulo","Es un polígono de tres lados."),
("un cuadrado","Es un cuadrilátero con cuatro lados iguales y cuatro ángulos rectos."),
("un rectángulo","Es un cuadrilátero con cuatro ángulos rectos."),
("el perímetro","Es la suma de las longitudes de los lados de una figura."),
("el área","Es la medida de la superficie que ocupa una figura."),
("un polinomio","Es una expresión algebraica formada por la suma de términos con exponentes enteros no negativos."),
("una ecuación","Es una igualdad que contiene una o más incógnitas."),
("un sustantivo","Es una palabra que nombra personas, animales, lugares, objetos o ideas."),
("un verbo","Es una palabra que expresa acciones, estados o procesos."),
("un adjetivo","Es una palabra que describe o caracteriza un sustantivo."),
("un sinónimo","Es una palabra cuyo significado es igual o similar al de otra."),
("un antónimo","Es una palabra que tiene un significado opuesto al de otra."),
("un párrafo","Es un conjunto de oraciones que desarrollan una idea."),
("una metáfora","Es una figura literaria que identifica dos realidades para expresar una semejanza."),
("la democracia","Es un sistema en el que la ciudadanía participa en las decisiones políticas."),
("la Constitución","Es la norma jurídica fundamental de un país."),
("la independencia","Es la condición de no depender políticamente de otro poder."),
("la agricultura","Es la actividad de cultivar la tierra para obtener alimentos y otros productos."),
("una computadora","Es una máquina que procesa información mediante instrucciones."),
("Python","Es un lenguaje de programación."),
("JavaScript","Es un lenguaje de programación muy usado en navegadores web."),
("HTML","Es un lenguaje de marcado que estructura páginas web."),
("CSS","Es un lenguaje que define la presentación visual de documentos web."),
("un algoritmo","Es una secuencia de instrucciones para resolver un problema."),
("un archivo","Es una unidad de información guardada en un dispositivo."),
("la memoria RAM","Es la memoria temporal que usa una computadora para ejecutar programas."),
("la CPU","Es el procesador que ejecuta instrucciones y realiza cálculos."),
("una GPU","Es un procesador especializado en operaciones paralelas, como gráficos y algunos cálculos de IA."),
("Internet","Es una red mundial de redes informáticas conectadas."),
("una contraseña","Es una clave que ayuda a proteger el acceso a una cuenta."),
("la inteligencia artificial","Es un conjunto de técnicas que permite a las máquinas realizar tareas que requieren cierta capacidad de aprendizaje o razonamiento.")
]
CAPITALS={"Ecuador":"Quito","Perú":"Lima","Colombia":"Bogotá","Argentina":"Buenos Aires","Chile":"Santiago","México":"Ciudad de México","España":"Madrid","Francia":"París","Italia":"Roma","Brasil":"Brasilia","Japón":"Tokio","Canadá":"Ottawa","Alemania":"Berlín","Uruguay":"Montevideo","Paraguay":"Asunción","Venezuela":"Caracas","Costa Rica":"San José"}
def build():
 rows={r["user"]:r["assistant"] for r in read_jsonl("data/demo.jsonl")}
 for qs,a in EXTRA:
  for q in qs:rows[q]=a
 for concept,a in FACTS:
  for q in (f"¿Qué es {concept}?",f"Define {concept}.",f"Explícame {concept} de forma sencilla.",f"¿Qué significa {concept}?",f"Dime qué es {concept}.",f"Definición de {concept}"):
   rows[q]=a
 for country,capital in CAPITALS.items():
  for q in (f"¿Cuál es la capital de {country}?",f"Capital de {country}",f"¿Qué ciudad es la capital de {country}?",f"Dime la capital de {country}."):
   rows[q]=f"La capital de {country} es {capital}."
 for a in range(16):
  for b in range(16):
   for sym,result in [("+",a+b),("-",a-b),("×",a*b)]:
    rows[f"¿Cuánto es {a} {sym} {b}?"]=f"{a} {sym} {b} = {result}."
    rows[f"{a} {sym} {b}"]=str(result)
 conversations=[
  ("¿Me puedes ayudar?","Claro. Cuéntame qué necesitas."),
  ("Estoy triste","Lamento que te sientas así. Si quieres, cuéntame qué pasó."),
  ("Estoy feliz","¡Me alegra saberlo!"),
  ("No entiendo","No pasa nada. Podemos repasar el tema paso a paso."),
  ("¿Puedes ver mi pantalla?","No puedo ver tu pantalla."),
  ("¿Puedes buscar en internet?","No tengo acceso a Internet para realizar búsquedas."),
  ("¿Dónde vivo?","No lo sé. Solo conozco la información que compartes conmigo."),
  ("Cuéntame un chiste","¿Qué hace una abeja en el gimnasio? ¡Zum-ba!"),
  ("Dame un consejo para estudiar","Estudia un tema a la vez, practica y toma descansos breves."),
  ("¿Cómo puedo ahorrar energía?","Apaga las luces y desconecta los aparatos cuando no los utilices."),
  ("¿Cómo cuidar el agua?","Cierra el grifo mientras te cepillas y repara las fugas."),
  ("Escribe una frase motivadora","Cada pequeño esfuerzo te acerca a tus objetivos."),
  ("¿Qué hago si no sé algo?","Consulta una fuente confiable y verifica la información."),
  ("¿Puedes leer archivos?","En esta versión no puedo analizar archivos adjuntos."),
 ]
 for q,a in conversations:rows[q]=a
 frozen={r["prompt"] for r in json.loads(Path("models/nexus-mini/heldout-evaluation.json").read_text())}|{q for q,_ in CASES}
 # Keep previously trained anchors, but avoid adding held-out benchmark prompts.
 rows={q:a for q,a in rows.items() if q not in frozen or q in ANCHORS}
 result=[{"user":q,"assistant":v} for q,v in rows.items()]
 test=[r for r in result if r["user"] not in ANCHORS and int.from_bytes(hashlib.sha256(r["user"].encode()).digest()[:4],"big")%11==0]
 testqs={r["user"] for r in test}
 return [r for r in result if r["user"] not in testqs],test

def main():
 p=argparse.ArgumentParser();p.add_argument("--resume",required=True);p.add_argument("--output",default="models/nexus-v2-instruct");p.add_argument("--steps",type=int,default=900);p.add_argument("--backup",action="store_true");a=p.parse_args()
 torch.set_num_threads(4);torch.manual_seed(113);random.seed(113)
 model,tok,meta=restore(a.resume);train,test=build();x,y,skip=sft_rows(tok,train,model.cfg.context);vx,vy,vskip=sft_rows(tok,test,model.cfg.context)
 out=Path(a.output);out.mkdir(parents=True,exist_ok=True)
 optimizer=torch.optim.AdamW(model.parameters(),lr=.00065,weight_decay=.01);start=time.monotonic();processed=0;best=float("inf")
 print(f"CPU {sum(p.numel() for p in model.parameters())} parámetros; {len(x)} instrucciones, {len(vx)} reservadas",flush=True)
 def val():
  model.eval();loss=[]
  with torch.inference_mode():
   for i in range(0,len(vx),12):
    _,l=model(vx[i:i+12],vy[i:i+12]);loss.append(l.item())
  model.train();return sum(loss)/len(loss)
 initial=val();print("Validación inicial",initial,flush=True)
 for step in range(1,a.steps+1):
  indices=torch.randint(len(x),(8,));_,loss=model(x[indices],y[indices]);optimizer.zero_grad(set_to_none=True);loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.0);optimizer.step();processed+=int((y[indices]!=-100).sum())
  if step%50==0:print(f"{step}/{a.steps} pérdida {loss.item():.3f}; {time.monotonic()-start:.1f}s",flush=True)
  if step%150==0 or step==a.steps:
   v=val();print("Validación",v,flush=True)
   if v<best:
    best=v
    training={**meta["training"],"instruction_steps":step,"instruction_train":len(x),"instruction_validation":len(vx),"instruction_val":v,"instruction_initial_val":initial,"trained_tokens":meta["training"].get("trained_tokens",0)+processed,"experimental":True,"random_initialization":True,"corpus_instruction":"original Spanish definitions, arithmetic, conversation variants; frozen test prompts omitted"}
    checkpoint(model,tok,out,training)
    if a.backup:
     from huggingface_hub import HfApi
     api=HfApi(token=os.environ["HF_TOKEN"])
     api.upload_folder(repo_id="Josue155/Nexus-AI",repo_type="space",revision="prototype-research",folder_path=str(out),path_in_repo="models/nexus-v2-instruct",allow_patterns=["config.json","model.safetensors","tokenizer.json"],commit_message=f"Nexus AI CPU: instruction checkpoint {step}")
     print("Checkpoint candidato respaldado",flush=True)
 print("Fin del tramo",flush=True)
if __name__=="__main__":main()
