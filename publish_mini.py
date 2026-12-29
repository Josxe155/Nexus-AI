"""Publish the explicitly authorized experimental Nexus AI 0.1 Space."""
import json
import os
from pathlib import Path
from huggingface_hub import HfApi

def main():
    root=Path(__file__).resolve().parent
    token=os.environ.get("HF_TOKEN")
    if not token:raise SystemExit("HF_TOKEN requerido en el entorno seguro")
    report=json.loads((root/"reports/mini-release.json").read_text())
    if report.get("version")!="0.1.0-experimental" or report["seen_exact"]!=report["seen_total"] or report["heldout_exact"]/report["heldout_total"]<.70:
        raise SystemExit("El modelo compacto no supera los criterios de demostración")
    api=HfApi(token=token);repo="Josue155/Nexus-AI"
    api.repo_info(repo_id=repo,repo_type="space",revision="main")
    result=api.upload_folder(repo_id=repo,repo_type="space",revision="main",folder_path=str(root),allow_patterns=["README.md","DATA_SOURCES.md","app.py","nexus-logo.svg","browser/*","requirements*.txt","nexus_ai/*.py","train*.py","prepare_corpus.py","stream_corpus.py","evaluate_lm.py","publish*.py","data/demo.jsonl","tests/*.py","models/nexus-mobile-plus/*.json","models/nexus-mobile-plus/model.safetensors","models/nexus-mini/*.json","models/nexus-mini/model.safetensors","reports/mini-release.json"],commit_message="Nexus AI 0.1 experimental: modelo CPU entrenado desde cero")
    print("Publicación:",result.commit_url)
if __name__=="__main__":main()
