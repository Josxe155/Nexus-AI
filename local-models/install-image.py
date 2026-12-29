#!/usr/bin/env python3
"""Explicit install of pinned CPU engine and SD1.5 model; never needed for web hosting."""
import argparse
import hashlib
import os
import pathlib
import platform
import shutil
import stat
import tempfile
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent
TAG = "master-1352-400a530"
ASSET = "sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64.zip"
ENGINE_URL = f"https://github.com/leejet/stable-diffusion.cpp/releases/download/{TAG}/{ASSET}"
ENGINE_SHA = "d4ea6a1a1e3d98ae55efb136ea62c1e86406547896766fc14dd75cc75e9393dd"
MODEL_FILE = "stable-diffusion-v1-5-pruned-emaonly-Q4_0.gguf"
MODEL_URL = f"https://huggingface.co/second-state/stable-diffusion-v1-5-GGUF/resolve/031b5f5df991f511b3f5fa8fed6d99048ababb69/{MODEL_FILE}"
MODEL_SHA = "b8944e9fe0b69b36ae1b5bb0185b3a7b8ef14347fe0fa9af6c64c4829022261f"
MODEL_SIZE = 1566768416

def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def download(url, final, checksum, expected_size=None):
    final.parent.mkdir(parents=True, exist_ok=True)
    if final.exists():
        if sha(final) != checksum:
            raise SystemExit(f"El archivo existente {final} tiene un checksum incorrecto. No será reemplazado automáticamente.")
        print(f"Ya validado: {final.name}")
        return
    fd, partial = tempfile.mkstemp(prefix=final.name+".", suffix=".part", dir=final.parent)
    partial = pathlib.Path(partial)
    try:
        digest = hashlib.sha256()
        total = 0
        with os.fdopen(fd, "wb") as target, urllib.request.urlopen(url, timeout=120) as response:
            while chunk := response.read(1024*1024):
                target.write(chunk)
                total += len(chunk)
                digest.update(chunk)
                if total // (128*1024*1024) != (total-len(chunk)) // (128*1024*1024):
                    print(f"{final.name}: {total // (1024*1024)} MiB", flush=True)
        if digest.hexdigest() != checksum or (expected_size and total != expected_size):
            raise SystemExit("La descarga no coincide con el SHA-256/tamaño esperado.")
        partial.replace(final)
        print(f"Validado: {final.name}, {total} bytes.")
    finally:
        partial.unlink(missing_ok=True)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--accept-model-license", action="store_true", help="Confirma que aceptas CreativeML Open RAIL-M.")
    p.add_argument("--weights-only", action="store_true", help="Descarga solo pesos (sirve también en Android/macOS/Windows con motor instalado).")
    p.add_argument("--directory", type=pathlib.Path, default=ROOT, help="Carpeta del motor y pesos locales.")
    a = p.parse_args()
    if not a.accept_model_license:
        p.error("Lee la licencia en https://huggingface.co/second-state/stable-diffusion-v1-5-GGUF y vuelve a ejecutar con --accept-model-license si la aceptas.")
    root = a.directory.resolve()
    if not a.weights_only:
        if platform.system() != "Linux" or platform.machine() not in {"x86_64","AMD64"}:
            p.error("El motor precompilado fijado es Linux x86_64. Instala/build el motor CPU oficial para tu plataforma y usa --weights-only.")
        archive = root/"downloads"/ASSET
        download(ENGINE_URL, archive, ENGINE_SHA)
        target = root/"bin"
        if not target.exists():
            with tempfile.TemporaryDirectory(prefix="nexus-sd-unzip-",dir=root) as d:
                out=pathlib.Path(d)/"bin"
                out.mkdir()
                with zipfile.ZipFile(archive) as z:
                    for member in z.infolist():
                        # This verified release contains plain files at archive root; reject symlinks, traversal and folders.
                        name=member.filename
                        if pathlib.PurePosixPath(name).name != name or "\\" in name or name in {".","..",""} or member.is_dir() or stat.S_ISLNK(member.external_attr>>16):
                            raise SystemExit("Ruta no válida en el archivo del motor.")
                        dest=out/name
                        with z.open(member) as src, dest.open("wb") as dst:
                            shutil.copyfileobj(src,dst)
                        dest.chmod(0o755 if name.startswith("sd-") or name.endswith(".so") or ".so." in name else 0o644)
                if not (out/"sd-cli").is_file():
                    raise SystemExit("No se encontró el motor sd-cli.")
                out.replace(target)
        elif not (target/"sd-cli").is_file():
            raise SystemExit(f"El directorio {target} existe pero no contiene sd-cli.")
    download(MODEL_URL, root/"weights"/MODEL_FILE, MODEL_SHA, MODEL_SIZE)
    print("Modelo instalado. Configura NEXUS_SD_BINARY y NEXUS_SD_MODEL si usas una ubicación distinta.")

if __name__ == "__main__":
    main()
