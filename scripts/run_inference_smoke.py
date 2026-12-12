"""Real-model inference smoke over dataset source images (no mocks).

Run from the repository root with the AI interpreter (Python 3.11 + TF 2.15):
    python scripts/run_inference_smoke.py

Picks one real image per class from data/rose/source/<class>/, runs the
active model through predictor.predict_image / predict_rose_problem, and
writes reports/integration_inference_smoke.json with genuine outputs only.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import predictor  # noqa: E402
from dataset_tools import CLASS_NAMES  # noqa: E402

results = []
failures = []

for class_name in CLASS_NAMES:
    folder = ROOT / "data" / "rose" / "source" / class_name
    image = next(iter(sorted(folder.glob("*.jpg"))))
    try:
        contract = predictor.predict_image(image)
        detailed = predictor.predict_rose_problem(str(image))
        results.append(
            {
                "class": class_name,
                "image": str(image.relative_to(ROOT)),
                "backend_contract": contract,
                "top_class": detailed["top_candidate"] if "top_candidate" in detailed else detailed.get("problem"),
                "confidence": detailed.get("confidence"),
                "model_version": detailed.get("model_version"),
                "class_probabilities": detailed.get("class_probabilities"),
            }
        )
        print(f"PASS {class_name}: predicted={contract['problem']} confidence={contract['confidence']}")
    except Exception as exc:  # noqa: BLE001 - record genuine failures
        failures.append({"class": class_name, "image": str(image), "error": repr(exc)})
        print(f"FAIL {class_name}: {exc!r}")

payload = {
    "active_model": json.loads((ROOT / "models" / "active_model.json").read_text(encoding="utf-8")),
    "classes_checked": len(CLASS_NAMES),
    "results": results,
    "failures": failures,
}
out = ROOT / "reports" / "integration_inference_smoke.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"wrote {out}")
if failures:
    sys.exit(1)
print("INFERENCE SMOKE PASSED")
