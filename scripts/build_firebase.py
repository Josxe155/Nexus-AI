"""Package the verified browser-only Nexus AI for static Firebase Hosting.
No deployment or project selection is performed by this build.
"""
from pathlib import Path
import shutil,json
from browser_runtime import place_runtime
ROOT=Path(__file__).resolve().parents[1]
src=ROOT/"browser"; model=ROOT/"models/nexus-mini"; dest=ROOT/"dist-firebase"
dest.mkdir(exist_ok=True); (dest/"model").mkdir(exist_ok=True)
for name in ("unified-config.mjs","unified-worker.mjs","unified-panel.mjs","local-model-client.mjs","local-model-panel.mjs","history-sync.mjs","dot.mjs","dot-weights.mjs","index.html","style.css","nexus-logo.svg","chat.mjs","worker.mjs","engine.mjs","tools.mjs","cloud.mjs","settings.mjs","sw.js",'studio.mjs','studio.css','communication.mjs','communication.css','creative.mjs','creative.css','integration-tools.mjs','integration-tools.css','favicon.svg','icons.mjs','model-catalog.mjs','refresh.css','vision-mini.mjs','vision-studio.mjs','vision-studio.css'):
    shutil.copy2(src/name,dest/name)
for name in ("config.json","tokenizer.json","model.safetensors"):
    shutil.copy2(model/name,dest/"model"/name)
(dest/"vision").mkdir(exist_ok=True)
shutil.copy2(ROOT/"models/vision-mini/model.json",dest/"vision/model.json")
if (dest/"favicon.ico").exists(): (dest/"favicon.ico").unlink()
place_runtime(dest/"vendor")
print("Build estático:",dest,"modelo principal: Nexus AI (Qwen3.5-4B)")
