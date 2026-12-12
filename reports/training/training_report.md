# FloraGuard Training Report

**Date:** 2026-12-01
**Result:** NO TRAINING RUN WAS PERFORMED — blocked by dataset quality gates.

## Why training was blocked

`dataset_tools.py split` (a hard prerequisite of `train_model.py`) refused the
dataset on 2026-12-01:

1. **Unresolved watermark status** — 84 of 88 powdery_mildew images are
   `watermark_status=review_required` (visible watermarks confirmed on 12
   quarantined images; the rest await full-resolution human review;
   queue: `reports/dataset/watermark_review_queue.csv`).
2. **Three of seven classes are empty** — `spider_mite`, `thrips`,
   `grey_mould` have zero images. No legitimate, verified, rose-specific
   source for these classes was found. Mapping generic insect/dry-leaf labels
   to these classes was explicitly rejected as unsupported.
3. Per project policy (≥100 genuine originals per class), even the cleared
   classes would need the missing classes filled before a 7-class model is
   meaningful.

Per the project's own rules — never weaken quality gates to make training
succeed; never train on an incomplete seven-class dataset — no training was
attempted. **No metrics in this report are fabricated: there are no metrics,
because there is no model.**

## What is ready

- `train_model.py` (MobileNetV2 transfer learning, 224×224, 7-class, two-stage
  fine-tuning, early stopping, checkpointing, seed control) — 57/57 pipeline
  tests pass.
- Validation + manifest audit: 388/388 images valid; manifest consistent.
- The 4-class subset that cleared review (304 images) is split-ready the
  moment the remaining blockers clear.
- All review decisions are audited in `dataset_change_log.csv` and reversible.

## Reproduction (once unblocked)

```powershell
python dataset_tools.py validate --data-dir data/rose/source --source-manifest data/rose/source_manifest.csv --output-dir reports/dataset
python dataset_tools.py split --data-dir data/rose --source-dir data/rose/source --source-manifest data/rose/source_manifest.csv --output data/rose/split_manifest.csv --seed 42
python train_model.py --data-dir data/rose --output-dir models --version v1 --dataset-version rose-data-1 --seed 42 --epochs 30 --batch-size 32 --confidence-threshold 0.60
python activate_model.py --model models
```

Expected deliverables after a real run: `floraguard_v1.keras`,
`floraguard_v1_metadata.json`, `floraguard_v1_evaluation.json`,
confusion-matrix PNG, incorrect-prediction CSV, and an appended
`experiments/experiments.jsonl` record.
