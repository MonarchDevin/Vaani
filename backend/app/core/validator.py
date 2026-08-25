import json
import re
from pathlib import Path
from typing import Tuple, Optional, List
import jsonschema
from backend.app.models.schemas import ISLSequenceResponse, SignSequenceItem
from backend.app.core.lexicon import lexicon_registry

BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent
SCHEMA_FILE = BASE_DIR / "voice_to_gesture_mvp_artifacts" / "schemas" / "isl_sequence.schema.json"
CONFIG_FILE = BASE_DIR / "voice_to_gesture_mvp_artifacts" / "config" / "mvp_limits.json"

class Validator:
    def __init__(self):
        self.schema = {}
        self.limits = {}
        self._load_schema()
        self._load_limits()

    def _load_schema(self):
        if SCHEMA_FILE.exists():
            self.schema = json.loads(SCHEMA_FILE.read_text(encoding="utf-8"))
        else:
            self.schema = {
                "type": "object",
                "required": ["status", "sequence"],
                "properties": {
                    "status": {"enum": ["supported", "unsupported"]},
                    "sequence": {"type": "array"}
                }
            }

    def _load_limits(self):
        if CONFIG_FILE.exists():
            self.limits = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
        else:
            self.limits = {
                "max_sequence_signs": 24,
                "llm_can_invent_sign_ids": False,
                "allow_unapproved_assets": False
            }

    def validate_sequence(self, sequence: List[SignSequenceItem]) -> Tuple[bool, Optional[str]]:
        self._load_limits()
        max_signs = self.limits.get("max_sequence_signs", 24)
        if len(sequence) > max_signs:
            return False, f"Sequence length ({len(sequence)}) exceeds maximum allowed ({max_signs} signs)."

        for item in sequence:
            if not re.match(r"^SIGN_([0-9]{5}|UNKNOWN)$", item.sign_id):
                return False, f"Invalid sign_id format: '{item.sign_id}'"

            sign = lexicon_registry.get_sign(item.sign_id)
            if not sign:
                return False, f"Sign ID '{item.sign_id}' does not exist in the approved vocabulary."

            if not self.limits.get("allow_unapproved_assets", False):
                if not sign.approved:
                    return False, f"Sign ID '{item.sign_id}' ({sign.label}) has not been approved for production."

        return True, None

validator = Validator()
