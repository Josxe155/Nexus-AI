"""Publish only the authorized Nexus AI Space, never delete unrelated files."""
import argparse
import json
import os
from pathlib import Path
from huggingface_hub import HfApi
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--revision",choices=["prototype-research","main"],default="prototype-research")
    p.add_argument("--human-reviewed",action="store_true")
    args=p.parse_args()
    root=Path(__file__).resolve().parent
    token=os.environ.get("HF_TOKEN")
    if not token:raise SystemExit("Falta HF_TOKEN en entorno seguro.")
    weights=root/"models/nexus-v2/selected/model.safetensors"
    if not weights.is_file():raise SystemExit("Falta el checkpoint v2; primero entrena.")
    if args.revision=="main":
        report=root/"evaluation-v2.json"
        if not args.human_reviewed or not report.is_file() or not json.loads(report.read_text()).get("release_gate"):
            raise SystemExit("Publicación principal bloqueada: evaluación y revisión humana requeridas.")
    api=HfApi(token=token);repo="Josue155/Nexus-AI"
    api.repo_info(repo_id=repo,repo_type="space")
    refs=api.list_repo_refs(repo_id=repo,repo_type="space")
    if args.revision not in [r.name for r in refs.branches]:
        api.create_branch(repo_id=repo,repo_type="space",branch=args.revision,revision="main")
    result=api.upload_folder(repo_id=repo,repo_type="space",revision=args.revision,folder_path=str(root),
        allow_patterns=["README.md","DATA_SOURCES.md","app.py","nexus-logo.svg","browser/*","requirements*.txt",".gitignore","nexus_ai/*.py","train*.py","prepare_corpus.py","stream_corpus.py","evaluate_lm.py","data/demo.jsonl","tests/*.py","models/nexus-mini/*.json","models/nexus-mini/model.safetensors","models/nexus-mobile-plus/*.json","models/nexus-mobile-plus/model.safetensors","models/nexus-v2/selected/config.json","models/nexus-v2/selected/model.safetensors","models/nexus-v2/selected/tokenizer.json","reports/*.json","reports/*.jsonl","evaluation-v2.json","notebooks/*.ipynb","publish_space.py"],
        commit_message="Nexus AI v2: entrenamiento propio, Gradio y evaluación")
    print("Publicado:",result.commit_url)
if __name__=="__main__":main()
