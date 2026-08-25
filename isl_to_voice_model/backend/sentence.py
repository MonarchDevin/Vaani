"""
Sentence Buffering and Natural Language Phrasing Module.

Converts accepted ISL concept tokens into stable sentence representations and natural spoken phrases
without hallucinating information not present in the signed tokens.

Adheres strictly to isl-model-artifacts/architecture.md and project-rules.md.
"""

from typing import List, Dict, Any, Optional
import time


class SentenceBuffer:
    """
    Manages active recognized ISL concept tokens, duplicate stabilization, and phrase formatting.
    """

    # Direct idiomatic ISL concept combinations to fluent spoken English
    IDIOMATIC_PATTERNS = {
        ("HELLO",): "Hello!",
        ("THANK_YOU",): "Thank you very much.",
        ("PLEASE",): "Please.",
        ("WATER", "PLEASE"): "Please give me some water.",
        ("PLEASE", "WATER"): "Please give me some water.",
        ("FOOD", "PLEASE"): "Please give me some food.",
        ("PLEASE", "FOOD"): "Please give me some food.",
        ("HELP", "PLEASE"): "Please help me.",
        ("PLEASE", "HELP"): "Please help me.",
        ("HELLO", "HOW_ARE_YOU"): "Hello, how are you?",
        ("HOW_ARE_YOU",): "How are you doing?",
        ("NAME",): "What is your name?",
        ("YES",): "Yes, that is correct.",
        ("NO",): "No, thank you.",
        ("GOOD",): "That is very good.",
        ("BAD",): "That is bad.",
        ("HELP",): "I need help, please.",
        ("EMERGENCY",): "This is an emergency!",
        ("HELP", "EMERGENCY"): "Help, this is an emergency!",
        ("EMERGENCY", "HELP"): "Help, this is an emergency!",
        ("DOCTOR", "PLEASE"): "Please call a doctor.",
        ("PLEASE", "DOCTOR"): "Please call a doctor.",
        ("WHERE", "DOCTOR"): "Where is the doctor?",
        ("DOCTOR", "WHERE"): "Where is the doctor?",
        ("WHERE", "WATER"): "Where can I find water?",
        ("WATER", "WHERE"): "Where can I find water?",
        ("WHERE", "FOOD"): "Where can I get food?",
        ("FOOD", "WHERE"): "Where can I get food?",
        ("TIME", "WHERE"): "What time is it?",
        ("TIME",): "What is the time?",
        ("GOODBYE",): "Goodbye, take care!",
        ("HELLO", "GOODBYE"): "Hello and goodbye!",
        ("FAMILY", "HELP"): "Please help my family.",
        ("FAMILY",): "This is my family."
    }

    # Individual concept word map
    CONCEPT_WORDS = {
        "HELLO": "Hello",
        "THANK_YOU": "Thank you",
        "PLEASE": "Please",
        "YES": "Yes",
        "NO": "No",
        "WATER": "Water",
        "HELP": "Help",
        "FOOD": "Food",
        "GOOD": "Good",
        "BAD": "Bad",
        "NAME": "Name",
        "HOW_ARE_YOU": "How are you",
        "EMERGENCY": "Emergency",
        "DOCTOR": "Doctor",
        "WHERE": "Where",
        "TIME": "Time",
        "GOODBYE": "Goodbye",
        "FAMILY": "Family"
    }

    def __init__(self, max_tokens: int = 10, debounce_window_sec: float = 1.0):
        self.max_tokens = max_tokens
        self.debounce_window_sec = debounce_window_sec
        self.tokens: List[Dict[str, Any]] = []

    def add_token(self, sign_id: str, confidence: float = 1.0, display_name: Optional[str] = None) -> bool:
        """
        Appends an accepted sign token to the sentence buffer if not duplicate within debounce window.

        Returns:
            bool: True if token was added, False if debounced.
        """
        now = time.time()

        if self.tokens:
            last_token = self.tokens[-1]
            if last_token["sign_id"] == sign_id:
                if (now - last_token["timestamp"]) < self.debounce_window_sec:
                    # Duplicate within cooldown window
                    return False

        token_entry = {
            "sign_id": sign_id,
            "display_name": display_name or self.CONCEPT_WORDS.get(sign_id, sign_id),
            "confidence": round(confidence, 3),
            "timestamp": now
        }

        self.tokens.append(token_entry)
        if len(self.tokens) > self.max_tokens:
            self.tokens.pop(0)

        return True

    def delete_last_token(self) -> Optional[Dict[str, Any]]:
        """
        Removes the last token from the sentence buffer.
        """
        if self.tokens:
            return self.tokens.pop()
        return None

    def clear(self):
        """
        Clears all tokens from the buffer.
        """
        self.tokens.clear()

    def get_token_list(self) -> List[Dict[str, Any]]:
        """
        Returns active token list.
        """
        return list(self.tokens)

    def render_spoken_sentence(self) -> str:
        """
        Converts the active sequence of tokens into a natural spoken English phrase.
        Does not invent facts not present in the sequence.
        """
        if not self.tokens:
            return ""

        sign_tuple = tuple(t["sign_id"] for t in self.tokens)

        # Check exact idiomatic pattern match
        if sign_tuple in self.IDIOMATIC_PATTERNS:
            return self.IDIOMATIC_PATTERNS[sign_tuple]

        # Check sub-sequences or join with natural concept names
        sign_ids = [t["sign_id"] for t in self.tokens]
        if "WHERE" in sign_ids and len(sign_ids) > 1:
            other_words = [self.CONCEPT_WORDS.get(sid, sid) for sid in sign_ids if sid != "WHERE"]
            return f"Where is {' '.join(other_words).lower()}?"

        if "PLEASE" in sign_ids and len(sign_ids) > 1:
            other_words = [self.CONCEPT_WORDS.get(sid, sid) for sid in sign_ids if sid != "PLEASE"]
            return f"Please {' '.join(other_words).lower()}."

        words = [self.CONCEPT_WORDS.get(t["sign_id"], t["display_name"]) for t in self.tokens]
        sentence = ", ".join(words)
        if not sentence.endswith((".", "!", "?")):
            sentence += "."
        return sentence


# Global sentence buffer instance
sentence_buffer = SentenceBuffer()
