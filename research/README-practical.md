# Practical instruction experiment (CPU only)

This experiment starts from the randomly initialized and trained Nexus mobile-plus 0.2 research weights already present on the source branch. Install the repository's training dependencies with a CPU-only PyTorch wheel, then from the repo root run:

`python research/train_practical.py`

Original Spanish practical examples are provided in practical-es.tsv; the script excludes exact frozen prompts and reserves 16 examples without exposing them to training. A separate factual screen and the original exact-match suite remain unchanged. Results are in reports/mobile-practical-2026-12-29.json.

The 50-step checkpoint had lower held-out loss, but its factual screen regressed from 4/20 to 3/20 and its practical responses were not useful. Do not deploy this candidate; the production weights remain unchanged. The failed weights are not included.
