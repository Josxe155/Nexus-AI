"""Download exact open-source WebAssembly runtime assets for Firebase Hosting."""
import hashlib, pathlib, urllib.request, os, shutil
VERSION = "4.1.0"
FILES = {
 "wllama.min.mjs": ("https://cdn.jsdelivr.net/npm/@wllama/wllama@"+VERSION+"/esm/index.min.js", "2ecbe275d43cfcfb853d431dc4a988bfb39252410b4d647f51db867aa7d117c7"),
 "wllama.wasm": ("https://cdn.jsdelivr.net/npm/@wllama/wllama@"+VERSION+"/esm/wasm/wllama.wasm", "4479bbad00e1d88b434c846313ceac3e47b4fb96107e691546e78ea3d99f62f5"),
 "wllama-compat.wasm": ("https://cdn.jsdelivr.net/npm/@wllama/wllama-compat@"+VERSION+"/wasm/wllama.wasm", "2e2607e958db4acb1938fdda61bced292eefbde8d79bb6e3293db2392be8cd3d"),
}
def place_runtime(destination):
 destination.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(pathlib.Path(__file__).with_name("WLLAMA-LICENSE.txt"),destination/"WLLAMA-LICENSE.txt")
 local=os.environ.get("NEXUS_BROWSER_RUNTIME_DIR")
 for name,(url,sha) in FILES.items():
  dest=destination/name
  if dest.exists() and hashlib.file_digest(dest.open("rb"),"sha256").hexdigest()==sha:continue
  tmp=dest.with_suffix(dest.suffix+".part")
  try:
   if local and (pathlib.Path(local)/name).is_file():shutil.copyfile(pathlib.Path(local)/name,tmp)
   else:
    with urllib.request.urlopen(url,timeout=120) as response,tmp.open("wb") as out:shutil.copyfileobj(response,out)
   if hashlib.file_digest(tmp.open("rb"),"sha256").hexdigest()!=sha:raise RuntimeError("Runtime hash mismatch: "+name)
   tmp.replace(dest)
  finally:tmp.unlink(missing_ok=True)
