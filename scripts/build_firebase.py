"""Package the verified browser-only Nexus AI for static Firebase Hosting.
No deployment or project selection is performed by this build.
"""
from pathlib import Path
import shutil,json
ROOT=Path(__file__).resolve().parents[1]
src=ROOT/"browser"; model=ROOT/"models/nexus-mini"; dest=ROOT/"dist-firebase"
dest.mkdir(exist_ok=True); (dest/"model").mkdir(exist_ok=True)
for name in ("index.html","style.css","nexus-logo.svg","chat.mjs","worker.mjs","engine.mjs","tools.mjs","cloud.mjs","settings.mjs","sw.js",'studio.mjs','studio.css','communication.mjs','communication.css','creative.mjs','creative.css','integration-tools.mjs','integration-tools.css'):
    shutil.copy2(src/name,dest/name)
for name in ("config.json","tokenizer.json","model.safetensors"):
    shutil.copy2(model/name,dest/"model"/name)
if (dest/"favicon.ico").exists(): (dest/"favicon.ico").unlink()
print("Build estático:",dest,"modelo:",json.loads((model/"config.json").read_text())["training"]["parameters"])
