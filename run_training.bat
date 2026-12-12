@echo off
cd /d G:\codes\FloweraAI
.venv\Scripts\python.exe train_model.py --data-dir data/rose --output-dir models --version v1 --dataset-version rose-data-1 --seed 42 --epochs 30 --batch-size 32 --confidence-threshold 0.60 --activate > training_full_log.txt 2>&1
echo EXIT_CODE=%ERRORLEVEL% >> training_full_log.txt
