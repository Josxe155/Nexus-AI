#!/usr/bin/env python3
"""Explicit opt-in GGUF downloader. No tokens, auth, or inference API.
Pins original model/quantization revisions and validates every byte with SHA-256.
Model weights are NOT checked into Git or Firebase.
"""
import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

HERE=Path(__file__).resolve().parent
MODELS=json.loads((HERE/'llm-models.json').read_text())
def sha256(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()
def valid(path,m):
    return (path.is_file() and not path.is_symlink() and path.stat().st_size==m['size']
            and sha256(path)==m['sha256'])
def download(model_id,directory):
    m=MODELS[model_id]
    if m.get('userProvided'):
        raise SystemExit('Obtén tu propio GGUF con una licencia Meta válida; no se automatiza esta descarga.')
    destination=directory/m['filename']
    if valid(destination,m):
        print('Verificado:',destination,flush=True);return
    if destination.exists():
        raise SystemExit(f'Existe un archivo con contenido distinto: {destination}. Muévelo antes de descargar.')
    size=m['size']
    if shutil.disk_usage(directory).free<size+100_000_000:
        raise SystemExit(f'Espacio insuficiente. Se necesitan {size} bytes más un margen de seguridad.')
    source=f"https://huggingface.co/{m['repository']}/resolve/{m['revision']}/{quote(m['filename'])}"
    print(f"Descarga explícita: {model_id} · {m['base']} · {size:,} bytes",flush=True)
    print(f"Licencia: {m['license']}; base: {m['baseSource']}",flush=True)
    temp_path=None
    try:
        with tempfile.NamedTemporaryFile(prefix='.download-',suffix='.part',delete=False,dir=directory) as output:
            temp_path=Path(output.name)
            checksum=hashlib.sha256(); received=0; last=0
            with urlopen(Request(source,headers={'User-Agent':'Nexus-AI-model-download/1.0'}),timeout=120) as response:
                if urlsplit(response.geturl()).scheme!='https':
                    raise RuntimeError('La descarga no es HTTPS.')
                for chunk in iter(lambda:response.read(4*1024*1024),b''):
                    received+=len(chunk)
                    if received>size:raise RuntimeError('Tamaño distinto al publicado.')
                    checksum.update(chunk);output.write(chunk)
                    if received-last>=100_000_000 or received==size:
                        print(f'{received/size:.1%} ({received:,}/{size:,} bytes)',flush=True);last=received
            if received!=size or checksum.hexdigest()!=m['sha256']:
                raise RuntimeError('Tamaño o SHA-256 distinto al manifiesto. No se instalará.')
            output.flush();os.fsync(output.fileno())
        # Exclusive final creation: do not overwrite another concurrently installed file.
        os.link(temp_path,destination)
        print(f'Pesos completos y SHA-256 verificados: {destination}',flush=True)
    finally:
        if temp_path is not None:
            with contextlib.suppress(FileNotFoundError):temp_path.unlink()
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('model',choices=[*MODELS,'all'])
    p.add_argument('--model-dir',default=os.environ.get('NEXUS_LLM_MODEL_DIR',str(HERE/'weights')))
    args=p.parse_args()
    directory=Path(args.model_dir).expanduser().resolve();directory.mkdir(parents=True,exist_ok=True)
    selected=([k for k,m in MODELS.items() if not m.get('userProvided')] if args.model=='all' else [args.model])
    for key in selected:download(key,directory)
if __name__=='__main__':main()
