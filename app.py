from pathlib import Path
import os
import threading
import torch
import gradio as gr
from nexus_ai.model import load_model,prompt_ids,decode

ROOT=Path(__file__).resolve().parent
MODEL_DIR=Path(os.getenv("NEXUS_MODEL_DIR",str(ROOT/"models/nexus-demo")))
torch.set_num_threads(min(4,os.cpu_count() or 1))
model=None
model_lock=threading.Lock()

def status():
    if not (MODEL_DIR/"model.safetensors").is_file():
        return "⚠️ Modelo no instalado. Ejecuta primero train.py o carga un checkpoint."
    return "Modelo experimental entrenado desde cero. Puede producir respuestas incorrectas o incoherentes."

def reply(message,history):
    global model
    if not isinstance(message,str) or not message.strip():
        return "Escribe un mensaje para continuar."
    if not (MODEL_DIR/"model.safetensors").is_file():
        return status()
    if len(message.encode("utf-8"))>2000:
        return "El prototipo admite mensajes de hasta 2000 bytes."
    with model_lock:
        if model is None:
            model,_=load_model(MODEL_DIR)
        prefix=prompt_ids(message.strip(),history or [])
        if len(prefix)>model.cfg.context:
            # Drop oldest turns, never the current complete user message.
            prefix=prompt_ids(message.strip())
        if len(prefix)>model.cfg.context:
            return "Este modelo experimental tiene una ventana de contexto pequeña. Prueba una pregunta más breve."
        result=decode(model.generate(prefix,max_new=120,temperature=0.0)).strip()
    return result or "El modelo aún no generó una respuesta. Necesita más entrenamiento."

demo=gr.ChatInterface(fn=reply,title="Nexus AI",description=status(),analytics_enabled=False,examples=["¿Qué es una estrella?","¿Quién eres?","¿Cuánto es 2 + 3?"],cache_examples=False)
if __name__=="__main__":
    demo.queue(default_concurrency_limit=1,max_size=16).launch(server_name="0.0.0.0",server_port=int(os.getenv("PORT","7860")))
