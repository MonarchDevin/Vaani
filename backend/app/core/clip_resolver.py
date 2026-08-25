import os
from pathlib import Path
from typing import List, Tuple, Optional
from backend.app.models.schemas import SignSequenceItem, ISLSequenceResponse
from backend.app.core.lexicon import lexicon_registry

BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent
MEDIA_CLIPS_DIR = BASE_DIR / "media" / "clips"

class ClipResolver:
    def resolve_sequence(self, sequence: List[SignSequenceItem]) -> Tuple[List[SignSequenceItem], Optional[str]]:
        resolved = []
        for item in sequence:
            if item.sign_id == "SIGN_UNKNOWN":
                clip_file = MEDIA_CLIPS_DIR / "unknown.mp4"
                item.clip_url = "/media/clips/unknown.mp4"
                item.label = "UNKNOWN"
                item.english_concept = item.original_word or "unknown word"
                item.is_unknown = True
                resolved.append(item)
                continue

            sign = lexicon_registry.get_sign(item.sign_id)
            if not sign:
                return [], f"Sign ID '{item.sign_id}' not found in registry."

            clip_file = MEDIA_CLIPS_DIR / f"{item.sign_id}_v1.mp4"
            
            if not clip_file.exists() or clip_file.stat().st_size == 0:
                # Fallback to unknown.mp4 if a sign file is missing
                item.clip_url = "/media/clips/unknown.mp4"
                item.label = sign.label
                item.english_concept = sign.label.lower().replace("_", " ")
                item.is_unknown = True
                resolved.append(item)
                continue

            item.clip_url = f"/media/clips/{clip_file.name}"
            item.label = sign.label
            item.english_concept = sign.label.lower().replace("_", " ")
            item.is_unknown = False
            resolved.append(item)

        return resolved, None

clip_resolver = ClipResolver()
