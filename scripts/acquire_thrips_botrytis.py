"""
Continue acquisition for thrips and grey_mould, plus top up spider_mite to 150.
Uses broader iNaturalist queries including plant_taxon_id=47792 (Rosa genus).
"""
import csv, hashlib, json, ssl, time, urllib.request
from datetime import date
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
CANDIDATE_DIR = PROJECT / "data" / "rose" / "source_candidate"
MANIFEST_OUT = PROJECT / "data" / "rose" / "candidate_acquisition_manifest.csv"
LOG = PROJECT / "reports" / "dataset" / "acquisition_log.txt"

SSL_CTX = ssl.create_default_context()
HEADERS = {"User-Agent": "FloraGuard/1.0", "Accept": "application/json"}
TODAY = date.today().isoformat()
OPEN_LICENCES = {"cc-by", "cc-by-sa", "cc0", "cc-by-nc", "cc-by-nd", "cc-by-nc-sa"}

MANIFEST_FIELDS = [
    "path", "class_name", "source_name", "source_url", "observation_id",
    "taxon_name", "plant_host", "licence", "observer", "acquisition_date",
    "sha256", "width", "height", "review_status", "watermark_status",
    "label_support", "label_evidence",
]

def log(msg):
    print(msg)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(msg + "\n")

def get_json(url, retries=3):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30, context=SSL_CTX) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            if i == retries-1: raise
            time.sleep(2**i)

def download_image(url, dest):
    try:
        if "inaturalist" in url:
            url = url.replace("/square.jpg","/original.jpg").replace("/medium.jpg","/original.jpg")
        req = urllib.request.Request(url, headers={"User-Agent": HEADERS["User-Agent"]})
        with urllib.request.urlopen(req, timeout=60, context=SSL_CTX) as r:
            data = r.read()
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        return hashlib.sha256(data).hexdigest()
    except Exception as e:
        log(f"  FAIL {url}: {e}")
        return None

def image_dims(path):
    try:
        from PIL import Image
        with Image.open(path) as im:
            return im.width, im.height
    except:
        return None, None

def load_existing():
    if not MANIFEST_OUT.exists():
        return [], set()
    with MANIFEST_OUT.open(newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    ids = {r["observation_id"] for r in rows if r.get("observation_id")}
    return rows, ids

def save_manifest(all_rows):
    with MANIFEST_OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=MANIFEST_FIELDS)
        w.writeheader()
        w.writerows(all_rows)

def fetch_and_download(class_name, queries, existing_ids, existing_files, target=150):
    dest_dir = CANDIDATE_DIR / class_name
    dest_dir.mkdir(parents=True, exist_ok=True)
    current = len(existing_files)
    log(f"\n--- {class_name}: current={current} target={target} ---")
    new_rows = []

    for q_label, url_template in queries:
        if current + len(new_rows) >= target:
            break
        log(f"  Query: {q_label}")
        for page in range(1, 30):
            if current + len(new_rows) >= target:
                break
            url = url_template + f"&page={page}&per_page=50"
            try:
                data = get_json(url)
            except Exception as e:
                log(f"    page {page} error: {e}")
                break
            obs_list = data.get("results", [])
            if not obs_list:
                break
            log(f"    page {page}: {len(obs_list)} obs, total={data.get('total_results')}")
            for obs in obs_list:
                if current + len(new_rows) >= target:
                    break
                obs_id = str(obs.get("id",""))
                if obs_id in existing_ids:
                    continue
                lic = (obs.get("license_code") or "").lower()
                if lic not in OPEN_LICENCES:
                    continue
                photos = obs.get("photos", [])
                if not photos:
                    continue
                taxon_name = (obs.get("taxon") or {}).get("name","")
                observer = (obs.get("user") or {}).get("login","unknown")
                for pi, photo in enumerate(photos[:2]):
                    if current + len(new_rows) >= target:
                        break
                    plic = (photo.get("license_code") or lic).lower()
                    if plic not in OPEN_LICENCES:
                        continue
                    purl = photo.get("url","")
                    if not purl:
                        continue
                    fname = f"inat_{obs_id}_{pi}.jpg"
                    dest = dest_dir / fname
                    if dest.exists():
                        sha = hashlib.sha256(dest.read_bytes()).hexdigest()
                    else:
                        log(f"    DL obs {obs_id} photo {pi} ({plic})")
                        sha = download_image(purl, dest)
                        if not sha:
                            continue
                        time.sleep(0.25)
                    w_px, h_px = image_dims(dest)
                    if w_px and h_px and min(w_px, h_px) < 100:
                        dest.unlink(missing_ok=True)
                        continue
                    rel = f"source_candidate/{class_name}/{fname}"
                    new_rows.append({
                        "path": rel, "class_name": class_name,
                        "source_name": "iNaturalist",
                        "source_url": f"https://www.inaturalist.org/observations/{obs_id}",
                        "observation_id": obs_id, "taxon_name": taxon_name,
                        "plant_host": "unconfirmed_rosa",
                        "licence": plic, "observer": observer,
                        "acquisition_date": TODAY, "sha256": sha,
                        "width": w_px or "", "height": h_px or "",
                        "review_status": "pending_review",
                        "watermark_status": "not_assessed",
                        "label_support": "source_documented",
                        "label_evidence": f"iNaturalist research-grade; taxon={taxon_name}",
                    })
                    existing_ids.add(obs_id)
            time.sleep(0.5)
    log(f"  -> {len(new_rows)} new images for {class_name}")
    return new_rows


# --- QUERIES ---
QUERIES = {
    "spider_mite": [
        ("TSSM all hosts CC-BY research-grade",
         "https://api.inaturalist.org/v1/observations?taxon_id=47744&photos=true&license=cc-by,cc-by-sa,cc0&quality_grade=research&identified=true&order=desc&order_by=votes"),
    ],
    "thrips": [
        ("Frankliniella occidentalis all CC",
         "https://api.inaturalist.org/v1/observations?taxon_id=52793&photos=true&license=cc-by,cc-by-sa,cc0,cc-by-nc&quality_grade=research&identified=true&order=desc&order_by=votes"),
        ("Thysanoptera order on Rosa",
         "https://api.inaturalist.org/v1/observations?taxon_id=47744&photos=true&license=cc-by,cc-by-sa,cc0,cc-by-nc&quality_grade=research&identified=true&taxon_id=48484&order=desc&order_by=votes"),
        ("Frankliniella any grade CC",
         "https://api.inaturalist.org/v1/observations?taxon_id=52793&photos=true&license=cc-by,cc-by-sa,cc0,cc-by-nc&identified=true&order=desc&order_by=votes"),
    ],
    "grey_mould": [
        ("Botrytis cinerea CC-BY research",
         "https://api.inaturalist.org/v1/observations?taxon_id=117879&photos=true&license=cc-by,cc-by-sa,cc0,cc-by-nc&quality_grade=research&identified=true&order=desc&order_by=votes"),
        ("Botrytis cinerea any grade CC",
         "https://api.inaturalist.org/v1/observations?taxon_id=117879&photos=true&license=cc-by,cc-by-sa,cc0,cc-by-nc&identified=true&order=desc&order_by=votes"),
        ("Botrytis genus CC",
         "https://api.inaturalist.org/v1/observations?taxon_id=55742&photos=true&license=cc-by,cc-by-sa,cc0,cc-by-nc&identified=true&order=desc&order_by=votes"),
    ],
}

if __name__ == "__main__":
    existing_rows, existing_ids = load_existing()
    log(f"\nContinuation run {TODAY} — existing manifest rows: {len(existing_rows)}")

    all_new = []
    for class_name, queries in QUERIES.items():
        dest_dir = CANDIDATE_DIR / class_name
        existing_files = list(dest_dir.glob("*.jpg")) if dest_dir.exists() else []
        rows = fetch_and_download(class_name, queries, existing_ids, existing_files, target=150)
        all_new.extend(rows)

    if all_new:
        save_manifest(existing_rows + all_new)

    log("\n=== FINAL COUNTS ===")
    for cls in ["spider_mite", "thrips", "grey_mould"]:
        d = CANDIDATE_DIR / cls
        n = len(list(d.glob("*.jpg"))) if d.exists() else 0
        log(f"  {cls}: {n} images")
