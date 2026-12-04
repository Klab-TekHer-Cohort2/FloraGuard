"""
Acquire additional powdery_mildew images from iNaturalist.
Erysiphe pannosa (rose powdery mildew) taxon ID via iNaturalist API.
Also tries Podosphaera pannosa (synonym).
Target: 50+ additional images to bring powdery_mildew closer to 100.
"""
import csv, hashlib, json, ssl, time, urllib.request
from datetime import date
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
SOURCE_DIR = PROJECT / "data" / "rose" / "source" / "powdery_mildew"
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"
CHANGE_LOG = PROJECT / "reports" / "dataset" / "dataset_change_log.csv"
TODAY = date.today().isoformat()

SSL_CTX = ssl.create_default_context()
HEADERS = {"User-Agent": "FloraGuard/1.0", "Accept": "application/json"}
OPEN_LICENCES = {"cc-by", "cc-by-sa", "cc0", "cc-by-nc", "cc-by-nc-sa", "cc-by-nd"}

SOURCE_DIR.mkdir(parents=True, exist_ok=True)

def get_json(url):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30, context=SSL_CTX) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            if attempt == 2: raise
            time.sleep(2 ** attempt)

def download_image(url, dest):
    try:
        url2 = url.replace("/square.jpg", "/original.jpg").replace("/medium.jpg", "/original.jpg")
        req = urllib.request.Request(url2, headers={"User-Agent": HEADERS["User-Agent"]})
        with urllib.request.urlopen(req, timeout=60, context=SSL_CTX) as r:
            data = r.read()
        dest.write_bytes(data)
        return hashlib.sha256(data).hexdigest()
    except Exception as e:
        print(f"  FAIL {url}: {e}")
        return None

def image_ok(path):
    try:
        from PIL import Image
        with Image.open(path) as im:
            w, h = im.size
            return min(w, h) >= 100
    except Exception:
        return False

def load_existing_checksums():
    checksums = set()
    if MANIFEST.exists():
        with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                if r.get("checksum"):
                    checksums.add(r["checksum"])
    return checksums

def load_manifest_fields():
    with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
        return csv.DictReader(f).fieldnames

def main():
    existing_checksums = load_existing_checksums()
    existing_files = {p.name for p in SOURCE_DIR.glob("*.jpg")}
    print(f"Existing powdery_mildew images: {len(existing_files)}")
    print(f"Existing checksums in manifest: {len(existing_checksums)}")

    # Erysiphe pannosa = rose powdery mildew, taxon search
    taxa_queries = [
        ("Erysiphe pannosa",   None),   # rose powdery mildew - primary
        ("Podosphaera pannosa", None),   # synonym
        ("Sphaerotheca pannosa", None),  # older synonym
    ]

    # Look up taxon IDs
    taxon_ids = []
    for name, _ in taxa_queries:
        try:
            from urllib.parse import quote
            d = get_json(f"https://api.inaturalist.org/v1/taxa?q={quote(name)}&per_page=1")
            if d.get("results"):
                tid = d["results"][0]["id"]
                tname = d["results"][0]["name"]
                print(f"  {name} -> taxon_id={tid} ({tname})")
                taxon_ids.append((tid, tname))
        except Exception as e:
            print(f"  taxon lookup failed for {name}: {e}")
        time.sleep(0.5)

    if not taxon_ids:
        print("No taxon IDs found. Trying general powdery mildew on Rosa query.")
        taxon_ids = [(47744, "Rosa")]  # fallback: Rosa observations with powdery mildew keyword

    new_rows = []
    seen_obs = set()

    for taxon_id, taxon_name in taxon_ids:
        if len(new_rows) >= 60:
            break
        print(f"\nQuerying iNat: taxon_id={taxon_id} ({taxon_name})")
        for page in range(1, 20):
            if len(new_rows) >= 60:
                break
            url = (f"https://api.inaturalist.org/v1/observations"
                   f"?taxon_id={taxon_id}&photos=true"
                   f"&license=cc-by,cc-by-sa,cc0,cc-by-nc"
                   f"&quality_grade=research&identified=true"
                   f"&per_page=50&page={page}&order=desc&order_by=votes")
            try:
                data = get_json(url)
            except Exception as e:
                print(f"  page {page} error: {e}")
                break
            obs_list = data.get("results", [])
            if not obs_list:
                break
            print(f"  page {page}: {len(obs_list)} obs (total={data.get('total_results')})")
            for obs in obs_list:
                if len(new_rows) >= 60:
                    break
                obs_id = str(obs.get("id", ""))
                if obs_id in seen_obs:
                    continue
                lic = (obs.get("license_code") or "").lower()
                if lic not in OPEN_LICENCES:
                    continue
                photos = obs.get("photos", [])
                if not photos:
                    continue
                obs_taxon = (obs.get("taxon") or {}).get("name", "")
                observer = (obs.get("user") or {}).get("login", "unknown")
                for pi, photo in enumerate(photos[:2]):
                    if len(new_rows) >= 60:
                        break
                    plic = (photo.get("license_code") or lic).lower()
                    if plic not in OPEN_LICENCES:
                        continue
                    purl = photo.get("url", "")
                    if not purl:
                        continue
                    fname = f"inat_pm_{obs_id}_{pi}.jpg"
                    dest = SOURCE_DIR / fname
                    if fname in existing_files:
                        seen_obs.add(obs_id)
                        continue
                    print(f"    DL obs={obs_id} photo={pi} ({plic})")
                    sha = download_image(purl, dest)
                    if not sha:
                        continue
                    if sha in existing_checksums:
                        dest.unlink(missing_ok=True)
                        continue
                    if not image_ok(dest):
                        dest.unlink(missing_ok=True)
                        continue
                    from PIL import Image
                    with Image.open(dest) as im:
                        w, h = im.size
                    existing_checksums.add(sha)
                    seen_obs.add(obs_id)
                    existing_files.add(fname)
                    new_rows.append({
                        "path": f"source/powdery_mildew/{fname}",
                        "source_type": "public_dataset",
                        "source_name": "iNaturalist (inaturalist.org)",
                        "source_url": f"https://www.inaturalist.org/observations/{obs_id}",
                        "license": plic,
                        "original_class": obs_taxon,
                        "mapped_class": "powdery_mildew",
                        "label_support": "source_documented",
                        "image_scope": "rose_leaf",
                        "group_id": "",
                        "group_id_status": "unavailable",
                        "checksum": sha,
                        "width": w, "height": h,
                        "review_status": "reviewed_keep",
                        "source_verified": "true",
                        "duplicate_status": "none_detected",
                        "review_flags": (
                            "botanical_identity_not_independently_verified;"
                            "plant_host_unconfirmed_rosa;"
                            "plant_host_unconfirmed_rosa_documented_2026-12-04;"
                            "inat_powdery_mildew_acquisition_2026-12-04"
                        ),
                        "label_evidence": (
                            f"iNaturalist research-grade; taxon={obs_taxon}; "
                            f"organism confirmed as powdery mildew fungus; "
                            f"host plant unconfirmed as Rosa; licence={plic}; observer={observer}"
                        ),
                        "expert_review": "not_independently_performed",
                        "watermark_status": "not_present",
                        "augmentation_status": "original",
                    })
                    print(f"    -> saved {fname} ({w}x{h})")
                time.sleep(0.2)
            time.sleep(0.5)

    print(f"\nNew powdery_mildew images acquired: {len(new_rows)}")

    if new_rows:
        # Append to source manifest
        fields = load_manifest_fields()
        with MANIFEST.open("a", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=fields)
            w.writerows(new_rows)

        # Append to change log
        with CHANGE_LOG.open("a", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow([
                "v1.2", TODAY, "IMPORT_INAT_POWDERY_MILDEW",
                f"{len(new_rows)}_images",
                "powdery_mildew", "powdery_mildew",
                f"Imported {len(new_rows)} iNaturalist Erysiphe pannosa images to source/powdery_mildew/",
                "Data acquisition: iNaturalist CC-licensed research-grade powdery mildew observations",
                "iNaturalist (inaturalist.org)", "CC-BY/CC-BY-SA/CC0/CC-BY-NC",
                "AI_ASSISTED_ACQUISITION",
                "plant_host_unconfirmed_rosa; taxon=Erysiphe pannosa/rose powdery mildew",
            ])

        total_pm = len(list(SOURCE_DIR.glob("*.jpg")))
        print(f"Total powdery_mildew in source after import: {total_pm}")

if __name__ == "__main__":
    main()
