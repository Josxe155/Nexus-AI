#!/usr/bin/env python3
"""Explicit installer for the pinned, public Whisper Medium Q5_0 checkpoint."""
import argparse
import hashlib
from pathlib import Path
import tempfile
from urllib.request import Request, urlopen

REVISION = "5359861c739e955e79d9a303bcbc70fb988958b1"
FILENAME = "ggml-medium-q5_0.bin"
SIZE = 539_212_467
SHA256 = "19fea4b380c3a618ec4723c3eef2eb785ffba0d0538cf43f8f235e7b3b34220f"
URL = f"https://huggingface.co/ggerganov/whisper.cpp/resolve/{REVISION}/{FILENAME}"


def verify(path: Path) -> bool:
    if not path.is_file() or path.stat().st_size != SIZE:
        return False
    digest = hashlib.sha256()
    with path.open("rb") as src:
        while chunk := src.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest() == SHA256


def download(dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    target = dest / FILENAME
    if target.exists():
        if verify(target):
            print(f"Ya verificado: {target}")
            return
        raise ValueError("El archivo de destino existe pero no coincide con SHA-256. No se sobrescribió.")
    partial = None
    try:
        with tempfile.NamedTemporaryFile(prefix=FILENAME + ".", suffix=".partial", dir=dest, delete=False) as out:
            partial = Path(out.name)
            request = Request(URL, headers={"User-Agent": "Nexus-AI-Voice-Installer/1.0"})
            digest = hashlib.sha256()
            received = 0
            with urlopen(request, timeout=90) as response:
                while chunk := response.read(1024 * 1024):
                    received += len(chunk)
                    if received > SIZE:
                        raise ValueError("Tamaño inesperado del archivo remoto.")
                    digest.update(chunk)
                    out.write(chunk)
                    if received % (32 * 1024 * 1024) == 0:
                        print(f"{received / SIZE:.0%}", flush=True)
        if received != SIZE or digest.hexdigest() != SHA256:
            raise ValueError("La descarga no coincide con el tamaño y SHA-256 oficiales.")
        # Do not replace a pre-existing destination even if another process created it.
        import os
        os.link(partial, target)
        print(f"Whisper Medium Q5_0 verificado: {target}")
    finally:
        if partial:
            partial.unlink(missing_ok=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dest", type=Path, default=Path(__file__).resolve().parent / "weights")
    args = ap.parse_args()
    try:
        download(args.dest)
    except (OSError, ValueError) as exc:
        ap.exit(1, f"No se instaló el modelo: {exc}\n")
