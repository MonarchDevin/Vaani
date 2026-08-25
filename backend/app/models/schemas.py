from pydantic import BaseModel, Field
from typing import List, Optional, Literal, Dict, Any

class ConceptItem(BaseModel):
    concept_id: str
    original_word: Optional[str] = None
    confidence: Optional[float] = 1.0

class SemanticRepresentation(BaseModel):
    status: Literal["supported", "unsupported"]
    intent: Optional[str] = None
    concepts: List[ConceptItem] = []
    confidence: float = 0.0
    reason: Optional[str] = None
    has_unknowns: bool = False

class SignSequenceItem(BaseModel):
    position: int
    sign_id: str = Field(..., pattern=r"^SIGN_([0-9]{5}|UNKNOWN)$")
    label: Optional[str] = None
    english_concept: Optional[str] = None
    original_word: Optional[str] = None
    clip_url: Optional[str] = None
    duration_ms: Optional[int] = None
    is_unknown: bool = False
    nms_marker: Optional[str] = None
    facial_expression: Optional[str] = None

class ISLSequenceResponse(BaseModel):
    status: Literal["supported", "unsupported"]
    transcript: Optional[str] = None
    intent: Optional[str] = None
    sequence: List[SignSequenceItem] = []
    reason: Optional[str] = None
    confidence: Optional[float] = 1.0
    total_signs: int = 0
    duration_estimate_sec: float = 0.0
    has_unknowns: bool = False
    nms_marker: Optional[str] = None
    facial_expression: Optional[str] = None

class LexiconSign(BaseModel):
    sign_id: str
    type: str = "concept"
    label: str
    english_concepts: List[str]
    approved_contexts: List[str] = []
    clip_path: Optional[str] = None
    clip_url: Optional[str] = None
    approved: bool = False
    technical_status: str = "pending"
    linguistic_review_status: str = "pending"
    is_custom_recording: bool = False

class PipelineStatus(BaseModel):
    step: int
    name: str
    status: Literal["pending", "processing", "completed", "error", "skipped"]
    data: Optional[Any] = None
    message: Optional[str] = None
