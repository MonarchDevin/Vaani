import os
import sys
import json
import shutil
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from backend.app.core.lexicon import lexicon_registry

OUTPUT_DIR = BASE_DIR / "flutter_mobile_package"
ASSETS_DIR = OUTPUT_DIR / "assets"
CLIPS_OUTPUT_DIR = ASSETS_DIR / "clips"
LIB_DIR = OUTPUT_DIR / "lib"
MEDIA_CLIPS_DIR = BASE_DIR / "media" / "clips"

def export_package():
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    CLIPS_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    LIB_DIR.mkdir(parents=True, exist_ok=True)

    print(f"[EXPORT] Exporting Flutter Mobile Package to: {OUTPUT_DIR}")

    # 1. Export Lexicon Data JSON
    lexicon_registry.sync_media_files()
    all_signs = lexicon_registry.get_all_signs()
    
    signs_data = []
    for s in all_signs:
        signs_data.append({
            "sign_id": s.sign_id,
            "label": s.label,
            "english_concepts": s.english_concepts,
            "clip_asset": f"assets/clips/{s.sign_id}_v1.mp4",
            "type": "digit" if s.label.startswith("DIGIT_") else ("letter" if s.label.startswith("LETTER_") else "concept")
        })

    json_path = ASSETS_DIR / "lexicon_data.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump({"signs": signs_data, "total_signs": len(signs_data), "version": "1.0.0"}, f, indent=2)
    print(f"[OK] Created {json_path} ({len(signs_data)} signs)")

    # 2. Copy Video Clips
    copied_count = 0
    for s in all_signs:
        src = MEDIA_CLIPS_DIR / f"{s.sign_id}_v1.mp4"
        if src.exists():
            dst = CLIPS_OUTPUT_DIR / f"{s.sign_id}_v1.mp4"
            shutil.copy2(src, dst)
            copied_count += 1
    
    # Also copy unknown.mp4 if present
    unknown_src = MEDIA_CLIPS_DIR / "unknown.mp4"
    if unknown_src.exists():
        shutil.copy2(unknown_src, CLIPS_OUTPUT_DIR / "unknown.mp4")

    print(f"[OK] Copied {copied_count} .mp4 video clips to {CLIPS_OUTPUT_DIR}")

if __name__ == "__main__":
    export_package()
