import os
import csv
import json
from pathlib import Path
from typing import Dict, List, Optional
from backend.app.models.schemas import LexiconSign

# Base directories
BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent
ARTIFACTS_DIR = BASE_DIR / "voice_to_gesture_mvp_artifacts"
DATA_DIR = BASE_DIR / "data"
MEDIA_CLIPS_DIR = BASE_DIR / "media" / "clips"

class LexiconRegistry:
    def __init__(self):
        self.signs_by_id: Dict[str, LexiconSign] = {}
        self.concept_to_sign_id: Dict[str, str] = {}
        self.label_to_sign_id: Dict[str, str] = {}
        self.load()

    def load(self):
        self.signs_by_id.clear()
        self.concept_to_sign_id.clear()
        self.label_to_sign_id.clear()

        # Add fallback SIGN_UNKNOWN
        unknown_sign = LexiconSign(
            sign_id="SIGN_UNKNOWN",
            label="UNKNOWN",
            english_concepts=["unknown", "unsupported", "unmatched"],
            approved_contexts=[],
            clip_path="clips/unknown.mp4",
            clip_url="/media/clips/unknown.mp4",
            approved=True,
            technical_status="active",
            linguistic_review_status="approved",
            is_custom_recording=False
        )
        self.signs_by_id["SIGN_UNKNOWN"] = unknown_sign
        self.label_to_sign_id["UNKNOWN"] = "SIGN_UNKNOWN"

        # 1. Load starter vocabulary
        vocab_file = ARTIFACTS_DIR / "data" / "starter_vocabulary_150.txt"
        if not vocab_file.exists():
            vocab_file = DATA_DIR / "starter_vocabulary_150.txt"

        if vocab_file.exists():
            with open(vocab_file, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line or "\t" not in line:
                        continue
                    parts = line.split("\t")
                    sign_id = parts[0].strip()
                    label = parts[1].strip()
                    
                    clean_concept = label.lower().replace("_", " ")
                    english_concepts = [clean_concept, label.lower()]
                    
                    synonyms = self._get_synonyms(label)
                    for syn in synonyms:
                        if syn not in english_concepts:
                            english_concepts.append(syn)

                    sign = LexiconSign(
                        sign_id=sign_id,
                        label=label,
                        english_concepts=english_concepts,
                        approved_contexts=[],
                        clip_path=f"clips/{sign_id}_v1.mp4",
                        clip_url=f"/media/clips/{sign_id}_v1.mp4",
                        approved=True,
                        technical_status="active",
                        linguistic_review_status="approved",
                        is_custom_recording=False
                    )
                    self.signs_by_id[sign_id] = sign
                    self.label_to_sign_id[label.upper()] = sign_id
                    
                    # Primary exact label match always gets priority
                    self.concept_to_sign_id[label.lower()] = sign_id
                    self.concept_to_sign_id[clean_concept.lower()] = sign_id
                    
                    for concept in english_concepts:
                        if concept.lower() not in self.concept_to_sign_id:
                            self.concept_to_sign_id[concept.lower()] = sign_id

        # 2. Check actual files in media/clips
        self.sync_media_files()

    def _get_synonyms(self, label: str) -> List[str]:
        # Handle digits
        if label.startswith("DIGIT_"):
            d = label.split("_")[1]
            digit_words = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine"}
            return [d, digit_words.get(d, d), f"digit {d}", f"number {d}"]

        # Handle letters (Fingerspelling)
        if label.startswith("LETTER_"):
            char = label.split("_")[1].lower()
            return [f"letter {char}", f"character {char}"]

        synonym_map = {
            "HELLO": ["hi", "hey", "greetings", "hello", "namaste"],
            "GOOD": ["fine", "nice", "well", "great", "good", "excellent", "superb"],
            "MORNING": ["morning"],
            "AFTERNOON": ["afternoon", "noon"],
            "NIGHT": ["night", "evening", "tonight"],
            "THANK_YOU": ["thanks", "thank you", "thank", "thankyou", "grateful"],
            "PLEASE": ["kindly", "please", "request"],
            "SORRY": ["apologies", "excuse me", "pardon", "sorry", "forgive me"],
            "WELCOME": ["you're welcome", "welcome"],
            "OKAY": ["ok", "alright", "fine", "okay", "agree", "done"],
            "I": ["i", "i am", "i'm", "myself"],
            "ME": ["me"],
            "MY": ["my", "mine"],
            "YOU": ["you", "you are", "you're"],
            "YOUR": ["your", "yours"],
            "HE": ["he", "him", "he's"],
            "SHE": ["she", "her", "she's"],
            "WE": ["we", "us", "we're", "ourselves"],
            "THEY": ["they", "them", "they're", "themselves"],
            "THIS": ["this"],
            "THAT": ["that"],
            "HERE": ["here"],
            "THERE": ["there"],
            "NOW": ["now", "currently", "at present", "right now"],
            "TODAY": ["today", "this day"],
            "TOMORROW": ["tomorrow"],
            "YESTERDAY": ["yesterday"],
            "LATER": ["afterwards", "later", "soon", "in a while"],
            "WANT": ["wants", "want", "desire", "wish", "longing"],
            "NEED": ["needs", "need", "require", "requirement", "must have", "must", "compulsory"],
            "LIKE": ["likes", "like", "fond of", "enjoy", "prefer"],
            "KNOW": ["knows", "know", "aware"],
            "UNDERSTAND": ["understands", "understand", "comprehend", "got it", "clear"],
            "GO": ["goes", "go", "going", "went", "travel", "head to", "depart"],
            "COME": ["comes", "come", "coming", "came", "arrive", "reach"],
            "STOP": ["stops", "stop", "halt", "pause", "cease"],
            "WAIT": ["waits", "wait", "waiting", "hold on", "stay"],
            "EAT": ["eats", "eat", "eating", "ate", "consume", "dine", "have lunch", "have dinner"],
            "DRINK": ["drinks", "drink", "drinking", "drank", "sip"],
            "SLEEP": ["sleeps", "sleep", "sleeping", "slept", "rest", "slumber"],
            "WAKE": ["wakes", "wake", "waking", "wake up", "awake"],
            "WORK": ["works", "work", "working", "job", "labor", "duty", "occupation"],
            "STUDY": ["studies", "study", "studying", "revise"],
            "READ": ["reads", "read", "reading"],
            "WRITE": ["writes", "write", "writing", "wrote", "compose", "note"],
            "HELP": ["helps", "help", "helping", "assist", "assistance", "support", "aid"],
            "NAME": ["name", "names"],
            "SCHOOL": ["school"],
            "COLLEGE": ["college", "university", "campus", "institute"],
            "HOME": ["home", "residence", "flat", "apartment", "dwelling"],
            "OFFICE": ["office", "workplace", "company", "firm"],
            "HOSPITAL": ["hospital", "clinic", "dispensary", "healthcare"],
            "WATER": ["water", "aqua"],
            "FOOD": ["food", "meal", "dinner", "lunch", "breakfast", "dish", "snacks"],
            "PHONE": ["phone", "mobile", "telephone", "cellphone", "smartphone"],
            "MONEY": ["money", "cash", "rupees", "rupee", "cost", "funds"],
            "TIME": ["time", "o'clock", "clock", "hour", "timing"],
            "FRIEND": ["friend", "friends", "pal", "buddy", "mate", "companion"],
            "FAMILY": ["family", "relatives", "household"],
            "MOTHER": ["mother", "mom", "mummy", "maa", "mommy"],
            "FATHER": ["father", "dad", "papa", "daddy"],
            "BROTHER": ["brother", "bro"],
            "SISTER": ["sister", "sis"],
            "DOCTOR": ["doctor", "dr", "physician"],
            "TEACHER": ["teacher", "prof", "professor", "sir", "madam", "instructor", "tutor"],
            "STUDENT": ["student", "pupil", "learner"],
            "CAN": ["can", "able to", "could", "capable"],
            "CANNOT": ["cannot", "can't", "unable", "not able"],
            "NO": ["no", "not", "don't", "do not", "never"],
            "YES": ["yes", "yeah", "yep", "sure", "correct", "affirmative"],
            "MONDAY": ["monday"],
            "TUESDAY": ["tuesday"],
            "WEDNESDAY": ["wednesday"],
            "THURSDAY": ["thursday"],
            "FRIDAY": ["friday"],
            "SATURDAY": ["saturday"],
            "SUNDAY": ["sunday"],
            "MILK": ["milk"],
            "BREAD": ["bread"],
            "RICE": ["rice"],
            "APPLE": ["apple"],
            "FRUIT": ["fruit", "fruits"],
            "MEDICINE": ["medicine", "medicines", "pills", "drug", "tablet"],
            "COMPUTER": ["computer", "pc", "laptop", "desktop"],
            "INTERNET": ["internet", "web", "online"],
            "WIFI": ["wifi", "wi-fi", "hotspot"],
            "TICKET": ["ticket", "pass", "boarding pass"],
            "PRICE": ["price", "cost", "rate", "bill", "fare", "fee"],
            "HOUSE": ["house", "building"],
            "ADDRESS": ["address", "location"],
            "NUMBER": ["number", "count", "digit"],
            "BAG": ["bag", "backpack", "luggage", "suitcase"],
            "LEARN": ["learn", "learning", "learnt"],
            "TEACH": ["teach", "teaching", "taught"],
            "WATCH": ["watch", "watching", "view"],
            "LISTEN": ["listen", "listening", "hear"],
            "BUY": ["buy", "buying", "bought", "purchase"],
            "PAY": ["pay", "paying", "paid"],
            "SEND": ["send", "sending", "sent"],
            "LOVE": ["love", "loving", "adore"],
            "REMEMBER": ["remember", "remembering", "recall"],
            "FORGET": ["forget", "forgot", "forgotten"],
            "EXCUSE_ME": ["excuse me", "pardon me"],
            "CONGRATULATIONS": ["congratulations", "congrats"],
            "HOW_MUCH": ["how much", "what is the price"],
            "HOW_MANY": ["how many", "what is the count"],
            "AGREE": ["agree", "agreed"],
            "MAYBE": ["maybe", "perhaps", "possibly"],
            "IMPORTANT": ["important", "crucial", "vital", "essential"],
            "NEW": ["new", "fresh", "latest", "recent"],
            "ONE": ["1", "one", "first"],
            "TWO": ["2", "two", "second"],
            "THREE": ["3", "three", "third"],
            "FOUR": ["4", "four", "fourth"],
            "FIVE": ["5", "five", "fifth"],
            "SIX": ["6", "six"],
            "SEVEN": ["7", "seven"],
            "EIGHT": ["8", "eight"],
            "NINE": ["9", "nine"],
            "TEN": ["10", "ten"],
            "SIT": ["sit", "sitting", "seated", "sit down", "have a seat"],
            "STAND": ["stand", "standing", "stood", "stand up"],
            "RUN": ["run", "running", "ran", "sprint", "sprinting", "jog", "jogging"],
            "WALK": ["walk", "walking", "walked", "stroll", "strolling"],
            "PLAY": ["play", "playing", "played", "game", "sports"],
            "COOK": ["cook", "cooking", "cooked", "prepare food", "bake", "baking"],
            "CLEAN": ["clean", "cleaning", "cleaned", "wash", "washing", "tidy", "tidying"],
            "DRIVE": ["drive", "driving", "drove", "ride", "riding"],
            "TALK": ["talk", "talking", "talked", "chat", "chatting", "speak with"],
            "LOOK": ["look", "looking", "looked", "glance", "stare", "check", "examine"],
            "VERY": ["very", "extremely", "really", "super", "highly", "so", "intensely", "so much"],
            "ANGRY": ["angry", "mad", "furious", "irritated", "annoyed", "pissed", "raging"],
            "AFRAID": ["afraid", "scared", "fear", "frightened", "terrified", "panic"],
            "EXCITED": ["excited", "thrilled", "enthusiastic", "eager"],
            "BORED": ["bored", "boring", "dull"],
            "PAIN": ["pain", "hurt", "hurting", "ache", "aching", "painful", "injury"],
            "HUNGRY": ["hungry", "starving", "famished", "appetite"],
            "THIRSTY": ["thirsty", "parched"],
            "ALWAYS": ["always", "constantly", "forever", "all the time"],
            "NEVER": ["never", "at no time", "not ever"],
            "SOMETIMES": ["sometimes", "occasionally", "at times", "now and then"],
            "QUICKLY": ["quickly", "fast", "rapidly", "swiftly", "hurry"],
            "TOGETHER": ["together", "combined", "jointly", "with each other"],
            "ALONE": ["alone", "single", "solitary", "by myself", "by yourself"],
            "ALL": ["all", "entire", "complete", "whole", "everyone", "everybody", "everything"],
            "SOME": ["some", "a few", "several", "certain", "any", "somebody", "someone"],
            "MANY": ["many", "a lot", "a lot of", "lots of", "plenty", "multiple", "numerous"],
            "LITTLE": ["little", "small amount", "slightly", "a bit", "tiny bit"],
            "DOOR": ["door", "gate", "entrance", "doorway"],
            "WINDOW": ["window", "glass window"],
            "KEY": ["key", "keys", "lock key"],
            "PEN": ["pen", "pencil", "marker", "ballpen"],
            "PAPER": ["paper", "document", "sheet", "page", "papers"],
            "BOY": ["boy", "son", "guy", "young boy", "male child"],
            "GIRL": ["girl", "daughter", "young girl", "female child"],
            "MAN": ["man", "men", "male", "gentleman", "adult man"],
            "WOMAN": ["woman", "women", "female", "lady", "adult woman"],
            "BANK": ["bank", "atm"],
            "AIRPORT": ["airport", "flight", "airplane", "plane"],
            "STATION": ["station", "railway station", "train station", "bus stop", "bus station", "metro"],
            "HOTEL": ["hotel", "lodge", "resort", "motel", "guest house"],
            "RESTAURANT": ["restaurant", "cafe", "diner", "eatery", "canteen"],
            "POLICE_STATION": ["police station", "police post", "cop station"],
            "SHIRT": ["shirt", "t-shirt", "tshirt", "top", "clothes", "wear", "dress"],
            "PANTS": ["pants", "trousers", "jeans", "slacks"],
            "SHOES": ["shoes", "sneakers", "boots", "footwear", "sandals"],
            "SUN": ["sun", "sunny", "sunlight", "sunshine"],
            "RAIN": ["rain", "raining", "rainy", "shower", "downpour"],
            "PROBLEM": ["problem", "issue", "trouble", "difficulty", "conflict"],
            "IDEA": ["idea", "thought", "solution", "plan", "suggestion"],
            # Signs 277 - 290
            "EARLY": ["early", "bright and early", "early morning"],
            "LATE": ["late", "delayed", "tardy"],
            "BREAKFAST": ["breakfast", "morning meal", "morning breakfast"],
            "LUNCH": ["lunch", "midday meal", "afternoon lunch"],
            "DINNER": ["dinner", "supper", "evening meal", "night meal"],
            "WITH": ["with", "along with", "accompanied by"],
            "EVERY": ["every", "each"],
            "EVERYDAY": ["everyday", "daily", "each day", "every day"],
            "FEEL": ["feel", "feeling", "feels", "felt", "sense"],
            "PARK": ["park", "garden", "playground"],
            "CLASS": ["class", "classroom", "lecture", "period"],
            "TELL": ["tell", "tells", "told", "telling", "inform", "say to"],
            "SOON": ["soon", "shortly", "in a moment"],
            "THEN": ["then", "afterwards", "next", "after that"],
            # New Vocabulary Words & Concepts
            "ACCIDENT": ["accident", "accidents", "crash", "car crash", "road accident", "collision", "mishap", "wreck", "smash", "casualty"],
            "ACCOUNT": ["account", "accounts", "bank account", "user account", "savings account", "profile", "bank balance", "ac"],
            "AMBULANCE": ["ambulance", "ambulances", "emergency vehicle", "medic van", "patient transport", "108", "102", "hospital van"],
            "APPLICATION": ["application", "applications", "app", "form", "apply", "request form", "job application", "admission form", "submission"],
            "APPOINTMENT": ["appointment", "appointments", "booking", "scheduled visit", "consultation", "doctor appointment", "slot", "reserved time"],
            "ARREST": ["arrest", "arrests", "arrested", "arresting", "detain", "detained", "apprehend", "apprehended", "captured", "bust", "handcuffed", "custody", "taken into custody"],
            "POLICE": ["police", "cop", "cops", "officer", "police officer", "inspector", "patrol", "law enforcement", "constable", "thana"],
            "BLOCKED": ["blocked", "block", "blocks", "blocking", "obstruct", "obstructed", "jammed", "clogged", "barrier", "roadblock", "sealed", "shut", "restricted"],
            "BLOOD_PRESSURE": ["blood pressure", "blood_pressure", "bp", "hypertension", "systolic", "blood pressure reading", "high bp", "low bp", "check bp"],
            "BORROW": ["borrow", "borrows", "borrowed", "borrowing", "loan", "take loan", "credit", "borrow money", "take temporary", "lend"],
            "BUILD": ["build", "builds", "built", "building", "construct", "constructed", "erect", "create", "construction", "assemble"],
            "CAMERA": ["camera", "cameras", "webcam", "photo", "lens", "photography", "video camera", "capture device"],
            "CASH": ["cash", "currency", "bills", "paper notes", "hard cash", "physical money", "banknotes"],
            "CASHBOOK": ["cashbook", "cash book", "passbook", "ledger", "ledger book", "accounting book", "balance book", "record book", "statement"],
            "CHANGE": ["change", "changes", "changed", "changing", "alter", "modify", "shift", "exchange", "switch", "difference", "coins", "loose money"],
            "COMMUNICATE": ["communicate", "communicates", "communicated", "communicating", "communication", "interaction", "converse", "convey", "express", "speak with", "dialogue", "share ideas"],
            "COMPARE": ["compare", "compares", "compared", "comparing", "comparison", "contrast", "evaluate", "match", "differentiate", "compare with"],
            "CRIME": ["crime", "crimes", "offense", "illegal act", "felony", "theft", "robbery", "criminal", "law breaking", "fraud"],
            "DECIDE": ["decide", "decides", "decided", "deciding", "decision", "decisions", "choice", "choose", "determine", "resolve", "select", "make up mind"],
            "DEPOSIT": ["deposit", "deposits", "deposited", "depositing", "bank deposit", "credit money", "put in bank", "save money", "add funds", "pay in"],
            "DISCUSS": ["discuss", "discusses", "discussed", "discussing", "discussion", "discussions", "talk over", "debate", "deliberate", "chat about"],
            "DISEASE": ["disease", "diseases", "illness", "illnesses", "sickness", "infection", "ailment", "medical condition", "disorder", "fever", "sick"],
            "EDUCATION": ["education", "schooling", "learning", "academic", "literacy", "training", "tuition"],
            "EQUAL": ["equal", "equals", "same", "equivalent", "even", "identical", "parity", "equality", "balanced", "matching"],
            "EXPLAIN": ["explain", "explains", "explained", "explaining", "explanation", "clarify", "describe", "elucidate", "elaborate", "make clear", "interpretation", "tell how"],
            "FROM": ["from", "originating from", "out of", "starting at", "since", "source from"],
            "GOVERNMENT": ["government", "governments", "govt", "administration", "state", "ministry", "authorities", "public sector", "official"],
            "GROUP": ["group", "groups", "team", "bunch", "collection", "crowd", "gathering", "committee", "batch", "cluster"],
            "HAND": ["hand", "hands", "palm", "fingers", "gesture hand", "handshape", "sign hand"],
            "IDENTIFY": ["identify", "identifies", "identified", "identifying", "identification", "recognize", "detect", "pinpoint", "determine", "verify identity", "spot"],
            "IMPROVE": ["improve", "improves", "improved", "improving", "improvement", "enhance", "upgrade", "better", "develop", "progress", "polish", "boost", "refine"],
            "INFORMATION": ["information", "info", "details", "facts", "data", "knowledge", "update", "briefing", "particulars"],
            "INTEREST": ["interest", "interests", "interest rate", "bank interest", "percentage", "curiosity", "keen on", "hobby"],
            "INTRODUCE": ["introduce", "introduces", "introduced", "introducing", "introduction", "present", "meet first time", "acquaint", "bring in", "self introduction"],
            "IT": ["it", "itself"],
            "KEEP": ["keep", "keeps", "kept", "keeping", "hold", "retain", "save", "store", "preserve", "maintain", "keep safe", "protect"],
            "MODEL": ["model", "models", "mock", "demo", "archetype", "template", "pattern", "ai model", "prototype"],
            "MOTION": ["motion", "motions", "movement", "movements", "moving", "gesture action", "kinetics", "motioning"],
            "MUTE": ["mute", "muted", "silent", "quiet", "sound off", "voiceless", "speech impaired", "silenced", "hush"],
            "NOTICE": ["notice", "notices", "noticed", "noticing", "announcement", "circular", "notification", "bulletin", "observe", "remark", "alert"],
            "REGISTER": ["register", "registers", "registered", "registering", "registration", "sign up", "enroll", "enrollment", "log in", "entry", "create account"],
            "SENTENCE": ["sentence", "sentences", "sentance", "phrase", "statement", "clause", "words", "line of text", "written line"],
            "SEPARATE": ["separate", "separates", "separated", "separating", "divide", "split", "isolate", "disconnect", "distinct", "apart", "partition"],
            "SHOW": ["show", "shows", "showed", "showing", "shown", "display", "demonstrate", "exhibit", "reveal", "present", "show me", "point out"],
            "SMILE": ["smile", "smiles", "smiled", "smiling", "grin", "beaming", "cheerful", "happy face", "pleasant", "laugh", "delight"]
        }
        return synonym_map.get(label, [])

    def sync_media_files(self):
        MEDIA_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
        for sign_id, sign in self.signs_by_id.items():
            if sign_id == "SIGN_UNKNOWN":
                clip_file = MEDIA_CLIPS_DIR / "unknown.mp4"
                if clip_file.exists() and clip_file.stat().st_size > 0:
                    sign.clip_path = "clips/unknown.mp4"
                    sign.clip_url = "/media/clips/unknown.mp4"
                continue

            expected_file = MEDIA_CLIPS_DIR / f"{sign_id}_v1.mp4"
            if expected_file.exists() and expected_file.stat().st_size > 0:
                sign.clip_path = str(expected_file.relative_to(BASE_DIR))
                sign.clip_url = f"/media/clips/{sign_id}_v1.mp4"
                sign.is_custom_recording = True
            else:
                sign.clip_url = f"/media/clips/{sign_id}_v1.mp4"

    def get_sign(self, sign_id: str) -> Optional[LexiconSign]:
        return self.signs_by_id.get(sign_id)

    def get_sign_by_label(self, label: str) -> Optional[LexiconSign]:
        sign_id = self.label_to_sign_id.get(label.upper())
        if sign_id:
            return self.signs_by_id.get(sign_id)
        return None

    def get_sign_by_concept(self, concept: str) -> Optional[LexiconSign]:
        concept_clean = concept.strip().lower()
        sign_id = self.concept_to_sign_id.get(concept_clean)
        if sign_id:
            return self.signs_by_id.get(sign_id)
        return None

    def get_all_signs(self) -> List[LexiconSign]:
        return [s for s in self.signs_by_id.values() if s.sign_id != "SIGN_UNKNOWN"]

    def register_clip(self, sign_id: str, filename: str, approved: bool = True):
        if sign_id in self.signs_by_id:
            sign = self.signs_by_id[sign_id]
            sign.clip_path = f"clips/{filename}"
            sign.clip_url = f"/media/clips/{filename}"
            sign.approved = approved
            sign.is_custom_recording = True
            sign.technical_status = "approved" if approved else "pending"
            sign.linguistic_review_status = "approved" if approved else "pending"
            return sign
        return None

lexicon_registry = LexiconRegistry()
