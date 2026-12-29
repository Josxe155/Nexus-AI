"""Deploy the authorized Nexus AI Space, without deleting unrelated files."""
import os
from pathlib import Path
from huggingface_hub import HfApi

def main():
    root=Path(__file__).resolve().parent
    token=os.environ.get("HF_TOKEN")
    if not token:
        raise SystemExit("Falta HF_TOKEN en los secretos del repositorio; nunca lo escribas en el código.")
    if not (root/"models/nexus-demo/model.safetensors").is_file():
        raise SystemExit("Falta el checkpoint; ejecuta entrenamiento antes de publicar.")
    api=HfApi(token=token)
    repo="Josue155/Nexus-AI"
    api.repo_info(repo_id=repo,repo_type="space")
    result=api.upload_folder(repo_id=repo,repo_type="space",folder_path=str(root),
        allow_patterns=["README.md","app.py","requirements.txt",".gitignore","nexus_ai/*.py","train.py","data/*.jsonl","tests/*.py","models/nexus-demo/config.json","models/nexus-demo/model.safetensors","publish_space.py"],
        commit_message="Publicar Nexus AI: prototipo entrenable y Gradio")
    print("Publicado:", result.commit_url)
if __name__=="__main__": main()
