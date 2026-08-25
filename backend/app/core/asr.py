import os
import io
import tempfile
from typing import Tuple, Optional
from faster_whisper import WhisperModel

class ASREngine:
    def __init__(self, model_size: str = "base.en"):
        self.model_size = model_size
        self._model: Optional[WhisperModel] = None

    @property
    def model(self) -> WhisperModel:
        if self._model is None:
            print(f"[ASREngine] Loading Faster-Whisper model '{self.model_size}' on CPU (int8)...")
            self._model = WhisperModel(
                self.model_size,
                device="cpu",
                compute_type="int8",
                download_root=os.path.join(tempfile.gettempdir(), "whisper_models")
            )
            print("[ASREngine] Model loaded successfully.")
        return self._model

    def transcribe_file(self, audio_file_path: str) -> Tuple[str, float]:
        segments, info = self.model.transcribe(
            audio_file_path,
            beam_size=5,
            language="en",
            vad_filter=True,
            vad_parameters=dict(min_silence_duration_ms=500)
        )

        texts = []
        confidences = []
        for segment in segments:
            texts.append(segment.text.strip())
            conf = min(1.0, max(0.0, 1.0 + (segment.avg_logprob / 5.0)))
            confidences.append(conf)

        full_text = " ".join(texts).strip()
        avg_conf = sum(confidences) / len(confidences) if confidences else 1.0
        return full_text, avg_conf

    def transcribe_bytes(self, audio_bytes: bytes, file_ext: str = ".wav") -> Tuple[str, float]:
        with tempfile.NamedTemporaryFile(suffix=file_ext, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        try:
            return self.transcribe_file(tmp_path)
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

asr_engine = ASREngine()
