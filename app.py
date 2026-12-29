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

# Visual identity lives entirely in the interface; inference and weights are unchanged.
NEXUS_THEME = gr.themes.Base(
    primary_hue=gr.themes.colors.blue,
    secondary_hue=gr.themes.colors.cyan,
    neutral_hue=gr.themes.colors.slate,
    font=["Inter", "system-ui", "sans-serif"],
).set(
    body_background_fill="#081322",
    body_background_fill_dark="#081322",
    body_text_color="#e7eefb",
    body_text_color_dark="#e7eefb",
    block_background_fill="#101f35",
    block_background_fill_dark="#101f35",
    block_border_color="#243b56",
    block_border_color_dark="#243b56",
    input_background_fill="#12243c",
    input_background_fill_dark="#12243c",
    input_border_color="#304963",
    input_border_color_dark="#304963",
    button_primary_background_fill="#1676df",
    button_primary_background_fill_dark="#1676df",
    button_primary_text_color="#ffffff",
    button_primary_text_color_dark="#ffffff",
)
NEXUS_CSS = """
:root, .gradio-container, .dark {
  color-scheme: dark;
  --body-background-fill: #081322 !important;
  --body-text-color: #e7eefb !important;
  --body-text-color-subdued: #a6b9d2 !important;
  --background-fill-primary: #101f35 !important;
  --background-fill-secondary: #12243c !important;
  --border-color-primary: #29425e !important;
  --link-text-color: #84bfff !important;
}
body { background: radial-gradient(ellipse at 12% 0%, #143f75 0%, transparent 48%), radial-gradient(ellipse at 92% 3%, #6d1930 0%, transparent 44%), #081322 !important; background-attachment:fixed !important; }
gradio-app {background:transparent !important;}
.gradio-container {background:radial-gradient(ellipse at 12% 0%,#143f75 0%,transparent 48%),radial-gradient(ellipse at 92% 3%,#6d1930 0%,transparent 44%),#081322 !important;background-attachment:fixed !important;max-width: 1120px !important; padding: clamp(5px,2vw,24px) clamp(5px,2vw,24px) 12px !important; margin: auto !important; width:100% !important; min-width:0 !important; box-sizing:border-box;}
.gradio-container .main {min-width:0 !important;padding-inline:clamp(0px,calc(8vw - 29px),32px) !important;}
#nexus-header { border: 0; padding: 0; background: transparent; }
.nx-header {display:flex;align-items:center;justify-content:space-between;gap:16px;padding:6px 0 18px;border-bottom:2px solid transparent;border-image:linear-gradient(90deg,#318aff,#243c5e 48%,#ed3d56) 1;}
.nx-brand {display:flex;align-items:center;gap:12px;}
.nx-mark {display:grid;place-items:center;width:48px;height:48px;border-radius:15px;background:linear-gradient(135deg,#1568da 0%,#17375a 54%,#b5203e 100%);border:1px solid #768fba;box-shadow:0 6px 22px #0005;flex:none;}
.nx-mark svg {width:100%;height:100%;display:block;}
.nx-brand strong {display:block;color:#eff6ff;font-size:20px;letter-spacing:-.04em;}
.nx-brand small {color:#a9c2dd;font-size:12px;letter-spacing:.04em;}
.nx-badge {display:flex;align-items:center;gap:7px;border:1px solid #335272;background:#132640;border-radius:50px;padding:8px 12px;font-size:12px;color:#accff8;white-space:nowrap;}
.nx-badge i {width:7px;height:7px;background:#6ac9fd;border-radius:50%;box-shadow:0 0 10px #30a8ff80;}
#nexus-intro {background:transparent;border:0;text-align:center;padding:12px 0 2px;}
.nx-intro h1 {font-size:clamp(26px,4vw,42px);line-height:1.15;font-weight:700;letter-spacing:-.05em;color:#f1f6ff;margin:8px 0 8px;}
.nx-intro p {color:#aec0d8;font-size:14px;margin:0 auto;max-width:630px;margin-inline:auto !important;}
#nexus-conversation {border:1px solid #304963 !important;background:#0d1b2d !important;border-radius:22px !important;box-shadow:0 12px 42px #0003;overflow:hidden;}
#nexus-conversation .user.message {background:linear-gradient(130deg,#1555a0,#21416d) !important;border:1px solid #538cd4 !important;color:#ffffff !important;border-radius:16px 16px 4px 16px !important;}
#nexus-conversation .bot.message {background:#142942 !important;border:1px solid #355476 !important;color:#eef5ff !important;border-radius:16px 16px 16px 4px !important;}
#nexus-conversation .user.message .prose, #nexus-conversation .bot.message .prose {color:#f1f6ff !important;}
#nexus-conversation .message-row button {color:#a9c3df !important;}
#nexus-conversation .examples {display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px !important;max-width:520px !important;width:100% !important;margin-inline:auto !important;padding:12px;}
#nexus-conversation .example {width:100% !important;min-width:0 !important;border-radius:14px !important;min-height:60px;white-space:normal;}
#nexus-conversation .example:hover {background:#1b3858 !important;border-color:#5b94d9 !important;}
#nexus-composer, .gr-group:has(#nexus-composer), .styler:has(#nexus-composer) {background:transparent !important;border:0 !important;box-shadow:none !important;border-radius:24px !important;}
#nexus-composer .input-container {border-radius:24px !important;min-height:54px;padding:7px 9px !important;border:1px solid #3b5472 !important;align-items:center;}
#nexus-composer textarea {font-size:16px !important;line-height:1.5 !important;color:#eef5ff !important;background:transparent !important;}
#nexus-composer textarea::placeholder {color:#91aac7 !important;}
#nexus-composer button {background:linear-gradient(110deg,#135ac3,#b51e38) !important;color:white !important;border:1px solid #726384 !important;min-height:36px;border-radius:18px !important;padding-inline:14px !important;}
button {transition:background-color .16s ease,border-color .16s ease,transform .16s ease;}
button:active {transform:scale(.98);}
#nexus-experimental {text-align:center;font-size:12px;color:#9eb4cd;padding:4px 0 0;}
#nexus-experimental a {color:#80bbff;}
footer {opacity:.85;color:#a6b9d2 !important;}
@media(max-width:600px){
 .gradio-container.gradio-container{padding:12px 10px 8px !important;width:100% !important;min-width:0 !important;}
 .gradio-container.gradio-container .main.main{padding:0 !important;min-width:0 !important;width:100% !important;}
 #nexus-header,#nexus-intro,#nexus-conversation,#nexus-composer{min-width:0 !important;}
 .nx-brand{min-width:0;flex:1;}
 .nx-brand small{white-space:normal;}
 .nx-brand strong{white-space:nowrap;}
 .nx-header{gap:8px;padding-bottom:12px;}
 .nx-mark{width:40px;height:40px;border-radius:12px;}
 .nx-brand{gap:9px;}
 .nx-brand strong{font-size:18px;}
 .nx-brand small{font-size:10px;}
 .nx-badge{padding:6px 8px;font-size:11px;flex:none;}
 .nx-brand small{display:none;}
 .nx-header .nx-badge{max-width:105px;overflow:hidden;text-overflow:ellipsis;}
 #nexus-header .prose,#nexus-intro .prose{padding:0 !important;}
 #nexus-intro .nx-intro h1{margin:4px 0 6px !important;}
 #nexus-intro .nx-intro p{font-size:12px;}
 #nexus-intro{padding:4px 0;}
 .nx-intro p{font-size:13px;}
 #nexus-conversation{border-radius:16px !important;max-height:clamp(200px,37dvh,300px) !important;}
 #nexus-conversation .examples{gap:8px !important;padding:8px !important;}
 #nexus-conversation .example{min-height:56px;font-size:13px !important;}
 #nexus-composer .input-container{min-height:50px;}
 #nexus-experimental{font-size:11px;}
 #nexus-experimental p {font-size:11px !important;}
}
@media(max-width:350px){ .nx-header .nx-badge{display:none !important;} }
@media(prefers-reduced-motion:reduce){button{transition:none;} button:active{transform:none;}}
"""
HEADER = """
<header class="nx-header">
  <div class="nx-brand"><span class="nx-mark" aria-hidden="true">
    """ + (ROOT/"nexus-logo.svg").read_text(encoding="utf-8") + """</span><div><strong>Nexus AI</strong><small>Inteligencia artificial propia</small></div>
  </div>
  <span class="nx-badge"><i aria-hidden="true"></i> 0.1 experimental</span>
</header>
"""
INTRO = """
<div class="nx-intro"><h1>¿En qué puedo ayudarte?</h1>
<p>Explora Nexus AI. Empieza con una pregunta sencilla o prueba una de las sugerencias.</p></div>
"""
with gr.Blocks(title="Nexus AI",analytics_enabled=False) as demo:
    gr.HTML(HEADER,elem_id="nexus-header")
    gr.HTML(INTRO,elem_id="nexus-intro")
    gr.ChatInterface(
        fn=hosted_reply,
        chatbot=gr.Chatbot(label="Conversación",elem_id="nexus-conversation",height=420,show_label=False),
        textbox=gr.Textbox(placeholder="Escribe tu mensaje…",elem_id="nexus-composer",container=False,scale=7,submit_btn="Enviar",stop_btn="Detener"),
        examples=["Hola","¿Quién eres?","¿Cuánto es 2 + 3?","¿Cuál es la capital de Ecuador?"],
        examples_label="Sugerencias para empezar",
        cache_examples=False,
        analytics_enabled=False,
    )
    gr.Markdown(status()+" · No compartas información sensible. [Código del proyecto](https://github.com/Josxe155/Nexus-AI)",elem_id="nexus-experimental")

if __name__=="__main__":
    # Serve the CPU browser experience at the original URL. Gradio remains
    # available at /servidor for testing and compatibility with the Space.
    from fastapi import FastAPI, HTTPException
    from fastapi.responses import FileResponse
    from fastapi.staticfiles import StaticFiles
    import uvicorn
    web=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)

    @web.get("/model/{name}")
    def browser_weights(name: str):
        types={"config.json":"application/json","tokenizer.json":"application/json",
               "model.safetensors":"application/octet-stream"}
        if name not in types:
            raise HTTPException(status_code=404)
        return FileResponse(ROOT/"models/nexus-mobile-plus"/name,media_type=types[name],
                            headers={"Cache-Control":"public, max-age=3600"})

    @web.get("/favicon.ico")
    def browser_favicon():
        return FileResponse(ROOT/"nexus-logo.svg",media_type="image/svg+xml")

    demo.queue(default_concurrency_limit=1,max_size=16)
    web=gr.mount_gradio_app(web,demo,path="/servidor",
        theme=NEXUS_THEME,css=NEXUS_CSS,favicon_path=str(ROOT/"nexus-logo.svg"),
        footer_links=[],show_error=False,ssr_mode=False)
    web.mount("/",StaticFiles(directory=ROOT/"browser",html=True),name="nexus-cpu")
    uvicorn.run(web,host="0.0.0.0",port=int(os.getenv("PORT","7860")))
