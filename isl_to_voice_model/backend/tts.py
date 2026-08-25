"""
Neural Text-to-Speech (TTS) Engine.

Synthesizes high-fidelity spoken audio using edge-tts (supporting Indian English and Hindi neural voices)
with audio caching and streaming response support.

Adheres to isl-model-artifacts/features.md and architecture.md.
"""

import os
import io
import hashlib
import asyncio
from typing import Optional, Dict

try:
    import edge_tts
    HAS_EDGE_TTS = True
except ImportError:
    HAS_EDGE_TTS = False


class TTSEngine:
    """
    Manages Neural Speech Synthesis and Audio Caching.
    """

    DEFAULT_VOICE = "en-IN-NeerjaNeural"  # Indian English Female Neural Voice
    AVAILABLE_VOICES = {
        "en-IN-NeerjaNeural": "Indian English (Female - Neerja)",
        "en-IN-PrabhatNeural": "Indian English (Male - Prabhat)",
        "hi-IN-SwaraNeural": "Hindi (Female - Swara)",
        "hi-IN-MadhurNeural": "Hindi (Male - Madhur)",
        "en-US-JennyNeural": "US English (Female - Jenny)"
    }

    def __init__(self, cache_dir: Optional[str] = None):
        if cache_dir is None:
            cache_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "audio_cache")
        self.cache_dir = cache_dir
        os.makedirs(self.cache_dir, exist_ok=True)
        self.memory_cache: Dict[str, bytes] = {}

    def _get_cache_key(self, text: str, voice: str, rate: str, pitch: str) -> str:
        content = f"{text}_{voice}_{rate}_{pitch}".encode("utf-8")
        return hashlib.md5(content).hexdigest()

    async def generate_speech(self,
                              text: str,
                              voice: Optional[str] = None,
                              rate: str = "+0%",
                              pitch: str = "+0Hz") -> Optional[bytes]:
        """
        Generates MP3 audio bytes for the given text.

        Never synthesizes 'UNKNOWN' or empty strings.
        """
        text = text.strip()
        if not text or text.upper() == "UNKNOWN":
            return None

        selected_voice = voice if voice in self.AVAILABLE_VOICES else self.DEFAULT_VOICE
        cache_key = self._get_cache_key(text, selected_voice, rate, pitch)

        # Check memory cache
        if cache_key in self.memory_cache:
            return self.memory_cache[cache_key]

        # Check file cache
        cache_file = os.path.join(self.cache_dir, f"{cache_key}.mp3")
        if os.path.exists(cache_file):
            with open(cache_file, "rb") as f:
                audio_data = f.read()
                self.memory_cache[cache_key] = audio_data
                return audio_data

        if not HAS_EDGE_TTS:
            return None

        try:
            communicate = edge_tts.Communicate(text, selected_voice, rate=rate, pitch=pitch)
            audio_buffer = bytearray()
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    audio_buffer.extend(chunk["data"])

            audio_data = bytes(audio_buffer)
            if audio_data:
                self.memory_cache[cache_key] = audio_data
                try:
                    with open(cache_file, "wb") as f:
                        f.write(audio_data)
                except Exception:
                    pass
                return audio_data
        except Exception as e:
            print(f"TTS generation error for '{text}': {e}")
            return None

        return None


# Global TTSEngine instance
tts_engine = TTSEngine()
