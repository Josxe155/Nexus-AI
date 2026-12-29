#!/usr/bin/env python3
"""Opt-in, pinned, checksum-verified installer of the official llama.cpp CPU engine.
Does not install weights or packages globally. Uses Python 3.12+.
"""
import argparse
import hashlib
import os
from pathlib import Path, PurePosixPath
import platform
import shutil
import stat
import sys
import tarfile
import tempfile
from urllib.request import Request, urlopen
import zipfile

HERE=Path(__file__).resolve().parent
TAG='b13805'
RELEASE='https://github.com/ggml-org/llama.cpp/releases/tag/'+TAG
ASSETS={
 ('Linux','x86_64'):('ubuntu-x64.tar.gz',24877904,'6c2631f792b1e86b9da1f8b9863b8013029a0a435f6091ce5f2c0c598261fad4'),
 ('Linux','arm64'):('ubuntu-arm64.tar.gz',20310927,'85e09dc2a07146a566c801566b8dc3a3f5461b163ee95e4d1c32ab0abfd6af36'),
 ('Android','arm64'):('android-arm64.tar.gz',89260101,'8c28228a6aadac7a0af461567ec95d2ffb27f8794be386187b4997944a6e73f6'),
 ('Darwin','arm64'):('macos-arm64.tar.gz',17971972,'5b5650479549b1f7d0d0a72d3155908a367d853402b3793b78609d8e15c6841b'),
 ('Windows','x86_64'):('win-cpu-x64.zip',27822940,'af28a189f4e95251f042aae6cca8a7574164f8bab1f3884db5403ef808d5a1fd'),
 ('Windows','arm64'):('win-cpu-arm64.zip',15644157,'ad5066d04ace45dd487d3dd31ad6818aad78d29d0331bc9c002c999f61869c2a'),
}
def asset_for():
    os_name=platform.system()
    if hasattr(sys,'getandroidapilevel') or 'com.termux' in os.environ.get('PREFIX',''):
        os_name='Android'
    cpu=platform.machine().lower()
    if cpu in {'aarch64','arm64'}:cpu='arm64'
    elif cpu in {'amd64','x64','x86_64'}:cpu='x86_64'
    return ASSETS.get((os_name,cpu))
def safe_extract(archive,out):
    if archive.name.endswith('.zip'):
        with zipfile.ZipFile(archive) as z:
            for member in z.infolist():
                name=member.filename
                pure=PurePosixPath(name)
                if pure.is_absolute() or '..' in pure.parts or '\\' in name or ':' in name or stat.S_ISLNK(member.external_attr>>16):
                    raise RuntimeError('Ruta no válida en el archivo ZIP.')
                dest=out.joinpath(*pure.parts)
                if member.is_dir():dest.mkdir(parents=True,exist_ok=True);continue
                dest.parent.mkdir(parents=True,exist_ok=True)
                with z.open(member) as src,dest.open('xb') as dst:shutil.copyfileobj(src,dst)
                if sys.platform!='win32':dest.chmod(0o755 if name.endswith('.exe') else 0o644)
    else:
        # Python 3.12+ data filter validates absolute paths, device nodes and
        # symlinks/hardlinks referencing data outside the extraction directory.
        with tarfile.open(archive,'r:gz') as tar:
            tar.extractall(out,filter='data')
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory',default=str(HERE/'bin'/'llama'),help='Ruta privada donde instalar motor y librerías.')
    args=parser.parse_args();target=Path(args.directory).expanduser().resolve()
    binary=target/('llama-server.exe' if os.name=='nt' else 'llama-server')
    if target.exists():
        if binary.is_file():
            print('Motor ya existente; no se reemplazó:',binary);return
        raise SystemExit(f'El directorio {target} existe; no se reemplazará.')
    asset=asset_for()
    if not asset:raise SystemExit('Plataforma sin binario fijado. Compila llama.cpp desde '+RELEASE+' y configura LLAMA_SERVER.')
    suffix,size,expected=asset;name=f'llama-{TAG}-bin-{suffix}'
    url=f'https://github.com/ggml-org/llama.cpp/releases/download/{TAG}/{name}'
    target.parent.mkdir(parents=True,exist_ok=True)
    print('Descarga explícita del motor CPU llama.cpp:',url,flush=True)
    with tempfile.TemporaryDirectory(prefix='.llama-',dir=target.parent) as temp:
        temp=Path(temp);archive=temp/name
        hashed=hashlib.sha256();received=0
        with urlopen(Request(url,headers={'User-Agent':'Nexus-AI-model-install/1.0'}),timeout=120) as response,archive.open('wb') as output:
            for chunk in iter(lambda:response.read(1024*1024),b''):
                received+=len(chunk)
                if received>size:raise RuntimeError('El archivo supera el tamaño fijado.')
                hashed.update(chunk);output.write(chunk)
        if received!=size or hashed.hexdigest()!=expected:raise RuntimeError('SHA-256 o tamaño no válidos. No se instalará el motor.')
        unpack=temp/'unpack';unpack.mkdir()
        safe_extract(archive,unpack)
        candidates=[p for p in unpack.rglob(binary.name) if p.is_file() and not p.is_symlink()]
        if len(candidates)!=1:raise RuntimeError('No se encontró un ejecutable único en la distribución.')
        src=candidates[0].parent
        if not src.is_relative_to(unpack):raise RuntimeError('Ruta del ejecutable no válida.')
        src.rename(target)
    print('Motor instalado y SHA-256 de distribución verificado:',binary)
    print('Utiliza LLAMA_SERVER si instalaste el motor fuera de local-models/bin/llama.')
if __name__=='__main__':main()
