import os
import re
from pathlib import Path
from typing import List
from backend.app.models.schemas import SemanticRepresentation, ConceptItem
from backend.app.core.lexicon import lexicon_registry

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None

BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent
PROMPT_FILE = BASE_DIR / "voice_to_gesture_mvp_artifacts" / "prompts" / "semantic_to_isl.md"

STOP_WORDS = {
    "the", "a", "an", "is", "are", "am", "was", "were", "be", "been", "being",
    "to", "of", "in", "at", "on", "for", "about", "into", "through",
    "during", "above", "below", "up", "down",
    "out", "off", "over", "under", "again", "further", "once",
    "will", "shall", "would", "should", "its", "do", "does", "did",
    "any"  # Conversational filler in questions
}

CONJUNCTIONS = {
    "and": "AND",
    "but": "BUT",
    "then": "THEN",
    "because": "BECAUSE",
    "so": "SO",
    "or": "OR",
    "while": "WHILE",
    "also": "ALSO",
    "before": "BEFORE",
    "after": "AFTER"
}

# Lemmatization & Morphological Root Mapping
LEMMAS = {
    # Verbs
    "helps": "help", "helped": "help", "helping": "help",
    "wants": "want", "wanted": "want", "wanting": "want",
    "needs": "need", "needed": "need", "needing": "need",
    "likes": "like", "liked": "like", "liking": "like",
    "knows": "know", "knew": "know", "known": "know", "knowing": "know",
    "understands": "understand", "understood": "understand", "understanding": "understand",
    "goes": "go", "going": "go", "went": "go", "gone": "go",
    "comes": "come", "coming": "come", "came": "come",
    "stops": "stop", "stopped": "stop", "stopping": "stop",
    "waits": "wait", "waited": "wait", "waiting": "wait",
    "eats": "eat", "ate": "eat", "eaten": "eat", "eating": "eat",
    "drinks": "drink", "drank": "drink", "drunk": "drink", "drinking": "drink",
    "sleeps": "sleep", "slept": "sleep", "sleeping": "sleep",
    "wakes": "wake", "woke": "wake", "woken": "wake", "waking": "wake",
    "works": "work", "worked": "work", "working": "work",
    "studies": "study", "studied": "study", "studying": "study",
    "reads": "read", "reading": "read",
    "writes": "write", "wrote": "write", "written": "write", "writing": "write",
    "sees": "see", "saw": "see", "seen": "see", "seeing": "see",
    "hears": "hear", "heard": "hear", "hearing": "hear",
    "speaks": "speak", "spoke": "speak", "spoken": "speak", "speaking": "speak",
    "gives": "give", "gave": "give", "given": "give", "giving": "give",
    "takes": "take", "took": "take", "taken": "take", "taking": "take",
    "makes": "make", "made": "make", "making": "make",
    "does": "do", "did": "do", "done": "do", "doing": "do",
    "has": "have", "had": "have", "having": "have",
    "lives": "live", "lived": "live", "living": "live",
    "meets": "meet", "met": "meet", "meeting": "meet",
    "calls": "call", "called": "call", "calling": "call",
    "learns": "learn", "learned": "learn", "learnt": "learn", "learning": "learn",
    "teaches": "teach", "taught": "teach", "teaching": "teach",
    "watches": "watch", "watched": "watch", "watching": "watch",
    "listens": "listen", "listened": "listen", "listening": "listen",
    "buys": "buy", "bought": "buy", "buying": "buy",
    "pays": "pay", "paid": "pay", "paying": "pay",
    "sends": "send", "sent": "send", "sending": "send",
    "loves": "love", "loved": "love", "loving": "love",
    "remembers": "remember", "remembered": "remember", "remembering": "remember",
    "forgets": "forget", "forgot": "forget", "forgotten": "forget", "forgetting": "forget",
    "feels": "feel", "felt": "feel", "feeling": "feel",
    "tells": "tell", "told": "tell", "telling": "tell",
    "arrests": "arrest", "arrested": "arrest", "arresting": "arrest",
    "blocks": "block", "blocked": "block", "blocking": "block",
    "borrows": "borrow", "borrowed": "borrow", "borrowing": "borrow",
    "builds": "build", "building": "build",
    "changes": "change", "changed": "change", "changing": "change",
    "communicates": "communicate", "communicated": "communicate", "communicating": "communicate",
    "compares": "compare", "compared": "compare", "comparing": "compare",
    "decides": "decide", "decided": "decide", "deciding": "decide",
    "deposits": "deposit", "deposited": "deposit", "depositing": "deposit",
    "discusses": "discuss", "discussed": "discuss", "discussing": "discuss",
    "explains": "explain", "explained": "explain", "explaining": "explain",
    "identifies": "identify", "identified": "identify", "identifying": "identify",
    "improves": "improve", "improved": "improve", "improving": "improve",
    "introduces": "introduce", "introduced": "introduce", "introducing": "introduce",
    "keeps": "keep", "kept": "keep", "keeping": "keep",
    "notices": "notice", "noticed": "notice", "noticing": "notice",
    "registers": "register", "registered": "register", "registering": "register",
    "separates": "separate", "separated": "separate", "separating": "separate",
    "shows": "show", "showed": "show", "showing": "show", "shown": "show",
    "smiles": "smile", "smiled": "smile", "smiling": "smile",
    "talks": "talk", "talked": "talk", "talking": "talk",
    
    # Nouns & Plurals
    "friends": "friend", "books": "book", "days": "day", "weeks": "week", "months": "month",
    "students": "student", "teachers": "teacher", "doctors": "doctor", "schools": "school",
    "colleges": "college", "hospitals": "hospital", "shops": "shop", "markets": "market",
    "rooms": "room", "roads": "road", "buses": "bus", "trains": "train", "cars": "car",
    "places": "place", "cities": "city", "houses": "house", "tickets": "ticket", "bags": "bag",
    "fruits": "fruit", "apples": "apple", "medicines": "medicine", "numbers": "number",
    "computers": "computer", "phones": "phone", "mothers": "mother", "fathers": "father",
    "brothers": "brother", "sisters": "sister", "children": "child", "persons": "person", "people": "person",
    "accidents": "accident", "accounts": "account", "ambulances": "ambulance", "applications": "application", "appointments": "appointment",
    "crimes": "crime", "decisions": "decision", "diseases": "disease", "governments": "government", "groups": "group", "hands": "hand",
    "models": "model", "motions": "motion", "sentences": "sentence"
}

class SemanticExtractor:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        self.model_name = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")
        self.prompt_template = ""
        self._load_prompt()

    def _load_prompt(self):
        if PROMPT_FILE.exists():
            self.prompt_template = PROMPT_FILE.read_text(encoding="utf-8")
        else:
            self.prompt_template = "Extract concepts matching approved ISL vocabulary."

    def extract(self, transcript: str, allow_unknown: bool = True, fallback_mode: str = "fingerspell", use_gemini: bool = True) -> SemanticRepresentation:
        self.api_key = os.getenv("GEMINI_API_KEY")
        self.model_name = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")
        self._load_prompt()

        transcript_clean = transcript.strip()
        if not transcript_clean:
            return SemanticRepresentation(
                status="unsupported",
                reason="Empty transcript received."
            )

        # 1. Try Gemini API first if enabled and configured
        if use_gemini and genai and self.api_key and self.api_key != "your_gemini_api_key_here":
            try:
                client = genai.Client(api_key=self.api_key)
                prompt = f"{self.prompt_template}\n\nTranscript to translate to ISL: \"{transcript_clean}\""
                
                response = client.models.generate_content(
                    model=self.model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=SemanticRepresentation,
                        temperature=0.0
                    )
                )
                if response.parsed:
                    sem_rep = response.parsed
                    if sem_rep.status == "supported" and sem_rep.concepts:
                        return sem_rep
            except Exception as e:
                print(f"[SemanticExtractor] Gemini API notice: {e}, falling back to offline rule extractor.")

        # 2. Deterministic Rule-Based NLP Semantic Extractor Fallback
        return self._extract_rule_based(transcript_clean, allow_unknown=allow_unknown, fallback_mode=fallback_mode)

    def _extract_rule_based(self, transcript: str, allow_unknown: bool = True, fallback_mode: str = "fingerspell") -> SemanticRepresentation:
        clean = re.sub(r"[^\w\s]", " ", transcript.lower())
        tokens = [t.strip() for t in clean.split() if t.strip()]

        if not tokens:
            return SemanticRepresentation(status="unsupported", reason="Empty transcript.")

        concepts: List[ConceptItem] = []
        has_unknowns = False
        i = 0

        # Multi-word collocation phrases
        multi_phrases = [
            ("thank you", ["THANK_YOU"]),
            ("good morning", ["GOOD", "MORNING"]),
            ("good afternoon", ["GOOD", "AFTERNOON"]),
            ("good night", ["GOOD", "NIGHT"]),
            ("excuse me", ["EXCUSE_ME"]),
            ("come here", ["COME_HERE"]),
            ("go there", ["GO_THERE"]),
            ("name card", ["NAME_CARD"]),
            ("police station", ["POLICE_STATION"]),
            ("how much", ["HOW_MUCH"]),
            ("how many", ["HOW_MANY"]),
            ("wake up", ["WAKE"]),
            ("every morning", ["EVERY", "MORNING"]),
            ("every day", ["EVERYDAY"]),
            ("every night", ["EVERY", "NIGHT"]),
            ("eat breakfast", ["BREAKFAST", "EAT"]),
            ("eat lunch", ["LUNCH", "EAT"]),
            ("eat dinner", ["DINNER", "EAT"]),
            ("with my friends", ["MY", "FRIEND", "WITH"]),
            ("with my friend", ["MY", "FRIEND", "WITH"]),
            ("with friends", ["FRIEND", "WITH"]),
            ("with friend", ["FRIEND", "WITH"]),
            ("want to", ["WANT"]),
            ("need to", ["NEED"]),
            ("like to", ["LIKE"]),
            ("don t know", ["NO", "KNOW"]),
            ("cannot do", ["CANNOT", "DO"]),
            ("blood pressure", ["BLOOD_PRESSURE"]),
            ("cash book", ["CASHBOOK"]),
            ("bank account", ["ACCOUNT"]),
            ("police officer", ["POLICE"]),
            ("sign up", ["REGISTER"]),
            ("slow down", ["SLOW"]),
            ("take loan", ["BORROW"]),
            ("check bp", ["BLOOD_PRESSURE"]),
            ("save money", ["DEPOSIT"]),
            ("make decision", ["DECIDE"]),
            ("sign language", [])
        ]

        while i < len(tokens):
            matched = False

            # Check multi-word phrases
            for phrase_str, phrase_concepts in multi_phrases:
                p_tokens = phrase_str.split()
                p_len = len(p_tokens)
                if i + p_len <= len(tokens):
                    window = " ".join(tokens[i : i + p_len])
                    if window == phrase_str:
                        for cid in phrase_concepts:
                            concepts.append(ConceptItem(concept_id=cid))
                        i += p_len
                        matched = True
                        break

            if matched:
                continue

            token = tokens[i]

            # 1. Check if token is digits / numbers (e.g. "402", "123")
            if token.isdigit():
                for digit_char in token:
                    concepts.append(ConceptItem(concept_id=f"DIGIT_{digit_char}"))
                i += 1
                continue
            
            # 2. Check conjunctions
            if token in CONJUNCTIONS:
                concepts.append(ConceptItem(concept_id=CONJUNCTIONS[token]))
                i += 1
                continue

            # 3. Check stop words
            if token in STOP_WORDS:
                i += 1
                continue

            # 4. Lemmatization (normalize tenses/plurals)
            norm_token = LEMMAS.get(token, token)

            # 5. Check dictionary word
            sign = lexicon_registry.get_sign_by_concept(norm_token) or lexicon_registry.get_sign_by_concept(token)
            if sign:
                concepts.append(ConceptItem(concept_id=sign.label))
            else:
                # 6. Check single letter
                if len(token) == 1 and token.isalpha():
                    concepts.append(ConceptItem(concept_id=f"LETTER_{token.upper()}"))
                elif allow_unknown:
                    if fallback_mode == "gesture":
                        concepts.append(ConceptItem(concept_id="UNKNOWN", original_word=token))
                    else:
                        for char in token:
                            if char.isalpha():
                                concepts.append(ConceptItem(concept_id=f"LETTER_{char.upper()}", original_word=token))
                            elif char.isdigit():
                                concepts.append(ConceptItem(concept_id=f"DIGIT_{char}", original_word=token))
                    has_unknowns = True
                else:
                    return SemanticRepresentation(
                        status="unsupported",
                        reason=f"Word '{token}' is not in approved vocabulary."
                    )

            i += 1

        if not concepts:
            return SemanticRepresentation(status="unsupported", reason="No meaningful concepts could be extracted.")

        # Determine Intent
        labels = [c.concept_id for c in concepts]
        intent = "STATEMENT"
        if any(w in labels for w in ["WHAT", "WHERE", "WHEN", "WHY", "HOW", "WHO", "WHICH", "HOW_MUCH", "HOW_MANY"]):
            intent = "WH_QUESTION"
        elif transcript.strip().endswith("?") or (tokens and tokens[0] in ["do", "does", "did", "can", "is", "are", "will", "would", "could", "should"]):
            intent = "YES_NO_QUESTION"
        elif any(w in labels for w in ["PLEASE", "HELP", "WANT", "NEED"]):
            intent = "REQUEST"
        elif any(w in labels for w in ["HELLO", "THANK_YOU", "WELCOME", "SORRY", "GOOD", "MORNING"]):
            intent = "SOCIAL_GREETING"
        elif any(w in labels for w in ["NO", "CANNOT"]):
            intent = "NEGATION"

        return SemanticRepresentation(
            status="supported",
            intent=intent,
            concepts=concepts,
            confidence=0.95,
            has_unknowns=has_unknowns
        )

semantic_extractor = SemanticExtractor()
