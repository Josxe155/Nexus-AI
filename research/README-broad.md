# Nexus broad CPU experiment

Randomly initialized 1,746,880 parameters, 3,072-token BPE, 128-token context. Six CPU threads, no external model or inference API. 4,195 Wikipedia documents in Spanish, new distributed sample seed 2041; 78 filtered OASST2 dialogue pairs acquired before receiving HTTP 429. Sampling stopped, and no alternate route or retry was used. Original nonnumeric instruction replay raised the filtered instruction pool to 600 examples; 245 normalized held-out prompt strings were excluded.

Pretraining: 700 optimizer steps. SFT: 350 optimizer steps. Validation losses improved, but the frozen answer screens failed: 1/20 keyword matches, 0/46 exact old prompts, 0/16 manually adequate practical replies. The model is not a useful general assistant. Keep production mini unchanged. No failed checkpoint weights are published.

Scripts:
- `research/fetch_broad_corpus.py` (bounded public sample; stops on an error; the report documents partial download).
- `research/prepare_broad_instructions.py` takes the prior practical report's path and prepares the filtered corpus.
- `train_lm.py --corpus data/corpus-broad-filtered --demo data/corpus-broad-filtered/empty-demo.jsonl --output models/nexus-broad-cpu --device cpu --vocab 3072 --width 160 --heads 5 --layers 4 --context 128 --pretrain-steps 700 --sft-steps 350 --batch 8 --eval-every 100 --eval-batches 8 --threads 6 --seed 2041 --lr .00065 --sft-lr .0004`
- `research/evaluate_broad.py` takes the same prior practical report path and records full outputs and limitations.
