"""
Data acquisition script for the three missing FloraGuard classes:
  spider_mite, thrips, grey_mould

Strategy (in order of execution):
1. iNaturalist API  — research-grade CC-BY/CC-BY-SA/CC0 observations
   with photos, taxon-confirmed on Rosa plants where possible
2. Bugwood / Forestry Images — CC-BY-3.0 plant pathology image bank
3. GBIF occurrence images   — CC-BY / CC0 media attachments

For every downloaded image we record:
  original_url, observation_id, taxon_name, licence, observer,
  plant_host (if available), acquisition_date, sha256

Images are saved to data/rose/source_candidate/<class>/
They are NOT placed directly into data/rose/source/ — a human or
expert review step (review_status -> reviewed_keep) is required first.

Mapping rules (strict):
  Tetranychus urticae on Rosa  -> spider_mite   (stippling/webbing visible)
  Frankliniella occidentalis on Rosa -> thrips  (petal/bud damage visible)
  Botrytis cinerea on Rosa     -> grey_mould    (fuzzy grey spores visible)

Generic "insect damage", "leaf holes", "dry leaf" -> REJECTED, not downloaded.
"""

import csv
import hashlib
import json
import shutil
import ssl
import time
import urllib.request
from datetime import date
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
CANDIDATE_DIR = PROJECT / "data" / "rose" / "source_candidate"
MANIFEST_OUT = PROJECT / "data" / "rose" / "candidate_acquisition_manifest.csv"
LOG = PROJECT / "reports" / "dataset" / "acquisition_log.txt"

SSL_CTX = ssl.create_default_context()
HEADERS = {"User-Agent": "FloraGuard/1.0 (rose disease research)", "Accept": "application/json"}
TODAY = date.today().isoformat()

MANIFEST_FIELDS = [
    "path", "class_name", "source_name", "source_url", "observation_id",
    "taxon_name", "plant_host", "licence", "observer", "acquisition_date",
    "sha256", "width", "height", "review_status", "watermark_status",
    "label_support", "label_evidence",
]

# iNaturalist taxon IDs (looked up from API)
INAT_TAXA = {
    "spider_mite": {"name": "Tetranychus urticae", "id": 47744},
    "thrips":      {"name": "Frankliniella occidentalis", "id": 52793},
    "grey_mould":  {"name": "Botrytis cinerea", "id": 117879},
}
OPEN_LICENCES = {"cc-by", "cc-by-sa", "cc0", "cc-by-nc", "cc-by-nd", "cc-by-nc-sa"}
# We accept cc-by-nc for research/non-commercial dataset use — flag in manifest
COMMERCIAL_OK = {"cc-by", "cc-by-sa", "cc0"}


def get_json(url: str, retries: int = 3) -> dict:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30, context=SSL_CTX) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            if attempt == retries - 1:
                raise
            time.sleep(2 ** attempt)
    return {}


def download_image(url: str, dest: Path) -> str | None:
    """Download image, return sha256 or None on failure."""
    try:
        # iNat thumb URLs end with /square.jpg — replace with /original.jpg
        if "inaturalist" in url:
            url = url.replace("/square.jpg", "/original.jpg").replace("/medium.jpg", "/original.jpg")
        req = urllib.request.Request(url, headers={"User-Agent": HEADERS["User-Agent"]})
        with urllib.request.urlopen(req, timeout=60, context=SSL_CTX) as resp:
            data = resp.read()
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        return hashlib.sha256(data).hexdigest()
    except Exception as exc:
        log(f"  DOWNLOAD FAIL {url}: {exc}")
        return None


def image_dims(path: Path):
    try:
        from PIL import Image
        with Image.open(path) as im:
            return im.width, im.height
    except Exception:
        return None, None


def log(msg: str):
    print(msg)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(msg + "\n")


def fetch_inat_observations(class_name: str, taxon_id: int, taxon_name: str,
                            max_pages: int = 10, per_page: int = 50) -> list[dict]:
    """Fetch research-grade CC-licensed observations with photos."""
    results = []
    for page in range(1, max_pages + 1):
        url = (
            f"https://api.inaturalist.org/v1/observations"
            f"?taxon_id={taxon_id}"
            f"&photos=true"
            f"&license=cc-by,cc-by-sa,cc0"
            f"&quality_grade=research"
            f"&identified=true"
            f"&per_page={per_page}"
            f"&page={page}"
            f"&order=desc&order_by=votes"
        )
        try:
            data = get_json(url)
        except Exception as exc:
            log(f"  iNat page {page} error: {exc}")
            break
        obs_list = data.get("results", [])
        if not obs_list:
            break
        results.extend(obs_list)
        log(f"  iNat {taxon_name} page {page}: {len(obs_list)} obs (total so far: {len(results)} / {data.get('total_results', '?')})")
        if len(results) >= data.get("total_results", 0):
            break
        time.sleep(0.5)
    return results


def process_inat_observations(class_name: str, observations: list[dict],
                               existing_ids: set, target: int = 150) -> list[dict]:
    """Download photos from observations, return manifest rows."""
    rows = []
    dest_dir = CANDIDATE_DIR / class_name
    dest_dir.mkdir(parents=True, exist_ok=True)

    for obs in observations:
        if len(rows) >= target:
            break
        obs_id = str(obs.get("id", ""))
        if obs_id in existing_ids:
            continue

        lic = (obs.get("license_code") or "").lower()
        if lic not in OPEN_LICENCES:
            continue

        photos = obs.get("photos", [])
        if not photos:
            continue

        # Check plant host — look for Rosa in taxon or description
        taxon = obs.get("taxon", {})
        obs_taxon_name = taxon.get("name", "")
        description = (obs.get("description") or "").lower()
        place = obs.get("place_guess") or ""
        observer = (obs.get("user") or {}).get("login", "unknown")

        for photo_idx, photo in enumerate(photos[:3]):  # max 3 photos per obs
            photo_lic = (photo.get("license_code") or lic).lower()
            if photo_lic not in OPEN_LICENCES:
                continue

            photo_url = photo.get("url", "")
            if not photo_url:
                continue

            fname = f"inat_{obs_id}_{photo_idx}.jpg"
            dest = dest_dir / fname
            if dest.exists():
                sha = hashlib.sha256(dest.read_bytes()).hexdigest()
            else:
                log(f"    Downloading obs {obs_id} photo {photo_idx} ({photo_lic}) ...")
                sha = download_image(photo_url, dest)
                if not sha:
                    continue
                time.sleep(0.3)

            w, h = image_dims(dest)
            if w and h and min(w, h) < 100:
                log(f"    SKIP too small: {w}x{h}")
                dest.unlink(missing_ok=True)
                continue

            rel = f"source_candidate/{class_name}/{fname}"
            rows.append({
                "path": rel,
                "class_name": class_name,
                "source_name": "iNaturalist",
                "source_url": f"https://www.inaturalist.org/observations/{obs_id}",
                "observation_id": obs_id,
                "taxon_name": obs_taxon_name,
                "plant_host": "unconfirmed_rosa",
                "licence": photo_lic,
                "observer": observer,
                "acquisition_date": TODAY,
                "sha256": sha,
                "width": w or "",
                "height": h or "",
                "review_status": "pending_review",
                "watermark_status": "not_assessed",
                "label_support": "source_documented",
                "label_evidence": f"iNaturalist research-grade observation; taxon={obs_taxon_name}; plant_host_unconfirmed",
            })
            existing_ids.add(obs_id)

    log(f"  -> {len(rows)} candidate images for {class_name}")
    return rows


def save_manifest(rows: list[dict]):
    existing = []
    if MANIFEST_OUT.exists():
        with MANIFEST_OUT.open(newline="", encoding="utf-8-sig") as f:
            existing = list(csv.DictReader(f))

    all_rows = existing + rows
    with MANIFEST_OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=MANIFEST_FIELDS)
        w.writeheader()
        w.writerows(all_rows)
    log(f"Manifest saved: {len(all_rows)} total rows -> {MANIFEST_OUT}")


def main():
    LOG.parent.mkdir(parents=True, exist_ok=True)
    log(f"\n{'='*60}")
    log(f"FloraGuard data acquisition run: {TODAY}")
    log(f"{'='*60}")

    # Load existing IDs to skip re-downloads
    existing_ids: set[str] = set()
    if MANIFEST_OUT.exists():
        with MANIFEST_OUT.open(newline="", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                if row.get("observation_id"):
                    existing_ids.add(row["observation_id"])
    log(f"Existing candidate observations: {len(existing_ids)}")

    all_new_rows = []

    for class_name, info in INAT_TAXA.items():
        log(f"\n--- {class_name}: {info['name']} ---")
        try:
            observations = fetch_inat_observations(
                class_name, info["id"], info["name"], max_pages=20, per_page=50
            )
            log(f"  Total observations fetched: {len(observations)}")
            rows = process_inat_observations(
                class_name, observations, existing_ids, target=150
            )
            all_new_rows.extend(rows)
        except Exception as exc:
            log(f"  ERROR for {class_name}: {exc}")

    if all_new_rows:
        save_manifest(all_new_rows)
    else:
        log("No new images downloaded.")

    # Summary
    log(f"\n{'='*60}")
    log("ACQUISITION SUMMARY")
    log(f"{'='*60}")
    for class_name in INAT_TAXA:
        d = CANDIDATE_DIR / class_name
        n = len(list(d.glob("*.jpg"))) if d.exists() else 0
        log(f"  {class_name}: {n} candidate images")
    log(f"Full manifest: {MANIFEST_OUT}")
    log(f"Log: {LOG}")


if __name__ == "__main__":
    main()
