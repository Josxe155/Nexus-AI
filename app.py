from pathlib import Path
import os
import threading
import json
# ZeroGPU is only used for inference in the configured Hugging Face Space.
ON_SPACE = bool(os.getenv("SPACE_ID"))
if ON_SPACE:
    import spaces
import torch
import gradio as gr
from nexus_ai.model import load_model,prompt_ids,decode as decode_v1
from nexus_ai.lm import restore,conversation,decode as decode_v2

ROOT=Path(__file__).resolve().parent
MODEL_DIR=Path(os.getenv("NEXUS_MODEL_DIR",str(ROOT/"models/nexus-mini")))
torch.set_num_threads(min(4,os.cpu_count() or 1))
model=None
tokenizer=None
version=None
model_lock=threading.Lock()

# ZeroGPU requires CUDA placement during startup (emulated before a call).
if ON_SPACE and (MODEL_DIR/"model.safetensors").is_file():
    version=json.loads((MODEL_DIR/"config.json").read_text()).get("format")
    if version==2:
        model,tokenizer,_=restore(MODEL_DIR,device="cuda")
    else:
        model,_=load_model(MODEL_DIR,device="cuda")

def status():
    if not (MODEL_DIR/"model.safetensors").is_file():
        return "⚠️ Modelo pendiente de entrenamiento y validación. No hay respuestas simuladas."
    return "**Versión 0.1 experimental** · Modelo compacto entrenado desde cero en CPU. Prueba saludos y preguntas sencillas; aún no tiene conocimiento general y puede responder mal."

def reply(message,history):
    global model,tokenizer,version
    if not isinstance(message,str) or not message.strip():
        return "Escribe un mensaje para continuar."
    if not (MODEL_DIR/"model.safetensors").is_file():
        return status()
    if len(message.encode("utf-8"))>4000:
        return "Este prototipo admite mensajes de hasta 4000 bytes."
    with model_lock:
        if model is None:
            version=json.loads((MODEL_DIR/"config.json").read_text()).get("format")
            if version==2:model,tokenizer,_=restore(MODEL_DIR)
            elif version==1:model,_=load_model(MODEL_DIR)
            else:raise ValueError("Formato de modelo desconocido")
        try:
            if version==2:
                prefix=conversation(tokenizer,message.strip(),history or [],model.cfg.context)
                result=decode_v2(tokenizer,model.generate(prefix,max_new=80,temperature=0)).strip()
            else:
                prefix=prompt_ids(message.strip(),history or [])
                if len(prefix)>model.cfg.context:prefix=prompt_ids(message.strip())
                if len(prefix)>model.cfg.context:raise ValueError("Contexto demasiado largo")
                result=decode_v1(model.generate(prefix,max_new=120,temperature=0.0)).strip()
        except ValueError:
            return "La ventana de contexto es pequeña. Prueba una pregunta más breve."
    return result or "El modelo aún no generó una respuesta. Necesita más entrenamiento."

if ON_SPACE:
    @spaces.GPU(duration=20)
    def hosted_reply(message,history):
        return reply(message,history)
else:
    hosted_reply=reply

demo=gr.ChatInterface(fn=hosted_reply,title="Nexus AI",description=status(),analytics_enabled=False,examples=["Hola","¿Quién eres?","¿Cuánto es 2 + 3?","¿Cuál es la capital de Ecuador?"],examples_label="Prueba Nexus AI",submit_btn="Enviar",stop_btn="Detener",cache_examples=False)
if __name__=="__main__":
    demo.queue(default_concurrency_limit=1,max_size=16).launch(server_name="0.0.0.0",server_port=int(os.getenv("PORT","7860")))
