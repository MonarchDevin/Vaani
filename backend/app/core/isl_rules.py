from typing import List, Tuple
from backend.app.models.schemas import SemanticRepresentation, SignSequenceItem, ConceptItem
from backend.app.core.lexicon import lexicon_registry

TIME_SIGNS = {
    "TODAY", "TOMORROW", "YESTERDAY", "NOW", "MORNING_TIME", "AFTERNOON", "NIGHT",
    "LATER", "BEFORE", "AFTER", "DAY", "WEEK", "MONTH",
    "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY",
    "ALWAYS", "NEVER", "SOMETIMES",
    # Routine & Time Signs
    "EARLY", "LATE", "SOON", "EVERYDAY", "EVERY", "MORNING", "THEN"
}
WH_SIGNS = {"WHAT", "WHERE", "WHEN", "WHY", "HOW", "WHO", "WHICH", "HOW_MUCH", "HOW_MANY"}
NEGATION_SIGNS = {"NO", "CANNOT"}
VERB_SIGNS = {
    "WANT", "NEED", "LIKE", "KNOW", "UNDERSTAND", "GO", "COME", "STOP",
    "WAIT", "EAT", "DRINK", "SLEEP", "WAKE", "WORK", "STUDY", "READ",
    "WRITE", "SEE", "HEAR", "SPEAK", "HELP", "GIVE", "TAKE", "MAKE",
    "DO", "HAVE", "LIVE", "MEET", "CALL", "OPEN", "CLOSE", "START", "FINISH",
    "LEARN", "TEACH", "WATCH", "LISTEN", "BUY", "PAY", "SEND", "LOVE",
    "REMEMBER", "FORGET",
    "SIT", "STAND", "RUN", "WALK", "PLAY", "COOK", "CLEAN", "DRIVE", "TALK", "LOOK",
    "FEEL", "TELL"
}
PLACE_SIGNS = {
    "SCHOOL", "COLLEGE", "HOME", "HOUSE", "OFFICE", "HOSPITAL", "SHOP", "MARKET",
    "BATHROOM", "ROOM", "ROAD", "CITY", "PLACE", "INDIA",
    "BANK", "AIRPORT", "STATION", "HOTEL", "RESTAURANT", "POLICE_STATION",
    "PARK", "CLASS"
}
OBJECT_SIGNS = {
    "WATER", "FOOD", "TEA", "COFFEE", "MILK", "BREAD", "RICE", "APPLE", "FRUIT",
    "MEDICINE", "BOOK", "PHONE", "MONEY", "PRICE", "TICKET", "BAG", "COMPUTER",
    "INTERNET", "WIFI", "ADDRESS", "NUMBER", "TIME",
    "BUS", "TRAIN", "CAR",
    "NAME", "NAME_CARD",
    "DOOR", "WINDOW", "KEY", "PEN", "PAPER", "SHIRT", "PANTS", "SHOES", "SUN", "RAIN", "PROBLEM", "IDEA",
    "BREAKFAST", "LUNCH", "DINNER"
}
SUBJECT_SIGNS = {
    "I", "ME", "MY", "YOU", "YOUR", "HE", "SHE", "WE", "THEY",
    "PERSON", "FRIEND", "FAMILY", "MOTHER", "FATHER", "BROTHER", "SISTER",
    "CHILD", "TEACHER", "STUDENT", "DOCTOR", "POLICE",
    "BOY", "GIRL", "MAN", "WOMAN"
}
MODIFIER_SIGNS = {
    "BIG", "SMALL", "HOT", "COLD", "HAPPY", "SAD", "TIRED", "SICK",
    "FAST", "SLOW", "EASY", "DIFFICULT", "BUSY", "READY", "IMPORTANT", "NEW",
    "GOOD", "BAD", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
    "MORE", "LESS", "SAME", "DIFFERENT",
    "VERY", "ANGRY", "AFRAID", "EXCITED", "BORED", "PAIN", "HUNGRY", "THIRSTY",
    "QUICKLY", "TOGETHER", "ALONE", "ALL", "SOME", "MANY", "LITTLE",
    "WITH"
}
CLAUSE_BOUNDARY_SIGNS = {"AND", "BUT", "THEN", "BECAUSE", "SO", "OR", "WHILE", "ALSO", "IF", "BEFORE", "AFTER"}
CAUSE_CONDITION_CONJUNCTIONS = {"BECAUSE", "SINCE", "IF", "WHEN"}

class ISLRealizationEngine:
    def realize(self, semantic_rep: SemanticRepresentation, fallback_mode: str = "fingerspell") -> List[SignSequenceItem]:
        if semantic_rep.status != "supported" or not semantic_rep.concepts:
            return []

        nms_marker, facial_expr = self.get_nms_marker(semantic_rep)

        # 1. Multi-clause sequential proposition segmentation
        clauses = self._segment_clauses(semantic_rep.concepts)
        
        all_reordered: List[ConceptItem] = []
        for clause in clauses:
            reordered = self._reorder_single_clause(clause)
            all_reordered.extend(reordered)

        # 2. Sequence Item Realization with Decoupled Lexicon Resolution
        sequence: List[SignSequenceItem] = []
        pos = 0

        for concept in all_reordered:
            lbl = concept.concept_id.upper()
            
            # Explicit Fingerspelling letter
            if lbl.startswith("LETTER_"):
                char = lbl.split("_")[1]
                sign = lexicon_registry.get_sign_by_label(lbl)
                sign_id = sign.sign_id if sign else "SIGN_UNKNOWN"
                clip_url = sign.clip_url if sign else "/media/clips/unknown.mp4"
                item = SignSequenceItem(
                    position=pos,
                    sign_id=sign_id,
                    label=lbl,
                    english_concept=f"letter {char.lower()}",
                    original_word=concept.original_word,
                    clip_url=clip_url,
                    is_unknown=False,
                    nms_marker="FINGERSPELLING",
                    facial_expression="🔤 Manual Alphabet (Fingerspelling)"
                )
                sequence.append(item)
                pos += 1

            # Explicit Digit
            elif lbl.startswith("DIGIT_"):
                digit = lbl.split("_")[1]
                sign = lexicon_registry.get_sign_by_label(lbl)
                sign_id = sign.sign_id if sign else "SIGN_UNKNOWN"
                clip_url = sign.clip_url if sign else "/media/clips/unknown.mp4"
                item = SignSequenceItem(
                    position=pos,
                    sign_id=sign_id,
                    label=lbl,
                    english_concept=f"digit {digit}",
                    original_word=concept.original_word,
                    clip_url=clip_url,
                    is_unknown=False,
                    nms_marker="DIGIT",
                    facial_expression="🔢 Number Sign (Digit)"
                )
                sequence.append(item)
                pos += 1

            elif lbl == "UNKNOWN":
                item = SignSequenceItem(
                    position=pos,
                    sign_id="SIGN_UNKNOWN",
                    label="UNKNOWN",
                    english_concept=concept.original_word or "unknown word",
                    original_word=concept.original_word,
                    clip_url="/media/clips/unknown.mp4",
                    is_unknown=True,
                    nms_marker="UNKNOWN",
                    facial_expression="❓ Unknown Concept Fallback"
                )
                sequence.append(item)
                pos += 1

            else:
                # 1. Check direct sign or synonym bridge in lexicon
                sign = lexicon_registry.get_sign_by_label(lbl) or lexicon_registry.get_sign_by_concept(lbl)
                
                # Sign specific NMS override
                item_nms = nms_marker
                item_facial = facial_expr
                if lbl in NEGATION_SIGNS:
                    item_nms = "HEAD_SHAKE"
                    item_facial = "🙅 Negation (Head Shake)"
                elif lbl in WH_SIGNS:
                    item_nms = "EYEBROWS_FURROWED"
                    item_facial = "🧐 WH-Question (Eyebrows Furrowed)"
                elif lbl == "ANGRY":
                    item_nms = "ANGRY_EXPRESSION"
                    item_facial = "😠 Intense Brow (Angry Emotion)"
                elif lbl in ["HAPPY", "EXCITED"]:
                    item_nms = "HAPPY_EXPRESSION"
                    item_facial = "😄 Excited/Happy (Big Smile)"
                elif lbl == "AFRAID":
                    item_nms = "AFRAID_EXPRESSION"
                    item_facial = "😨 Afraid/Fear (Wide Eyes)"

                if sign:
                    item = SignSequenceItem(
                        position=pos,
                        sign_id=sign.sign_id,
                        label=sign.label,
                        english_concept=sign.label.lower().replace("_", " "),
                        clip_url=sign.clip_url,
                        is_unknown=False,
                        nms_marker=item_nms,
                        facial_expression=item_facial
                    )
                    sequence.append(item)
                    pos += 1
                else:
                    # 2. Unrecorded word -> Decoupled Auto-Fingerspell Resolution
                    orig = concept.original_word or lbl
                    if fallback_mode == "fingerspell" and orig:
                        for char in orig:
                            if char.isalpha():
                                char_label = f"LETTER_{char.upper()}"
                                char_sign = lexicon_registry.get_sign_by_label(char_label)
                                sequence.append(SignSequenceItem(
                                    position=pos,
                                    sign_id=char_sign.sign_id if char_sign else "SIGN_UNKNOWN",
                                    label=char_label,
                                    english_concept=f"letter {char.lower()}",
                                    original_word=orig,
                                    clip_url=char_sign.clip_url if char_sign else "/media/clips/unknown.mp4",
                                    is_unknown=False,
                                    nms_marker="FINGERSPELLING",
                                    facial_expression="🔤 Manual Alphabet (Fingerspelling)"
                                ))
                                pos += 1
                            elif char.isdigit():
                                digit_label = f"DIGIT_{char}"
                                digit_sign = lexicon_registry.get_sign_by_label(digit_label)
                                sequence.append(SignSequenceItem(
                                    position=pos,
                                    sign_id=digit_sign.sign_id if digit_sign else "SIGN_UNKNOWN",
                                    label=digit_label,
                                    english_concept=f"digit {char}",
                                    original_word=orig,
                                    clip_url=digit_sign.clip_url if digit_sign else "/media/clips/unknown.mp4",
                                    is_unknown=False,
                                    nms_marker="DIGIT",
                                    facial_expression="🔢 Number Sign (Digit)"
                                ))
                                pos += 1
                    else:
                        item = SignSequenceItem(
                            position=pos,
                            sign_id="SIGN_UNKNOWN",
                            label="UNKNOWN",
                            english_concept=lbl.lower().replace("_", " "),
                            original_word=orig or lbl.lower(),
                            clip_url="/media/clips/unknown.mp4",
                            is_unknown=True,
                            nms_marker="UNKNOWN",
                            facial_expression="❓ Unknown Concept Fallback"
                        )
                        sequence.append(item)
                        pos += 1

        return sequence

    def get_nms_marker(self, semantic_rep: SemanticRepresentation) -> Tuple[str, str]:
        intent = semantic_rep.intent or "STATEMENT"
        labels = [c.concept_id.upper() for c in semantic_rep.concepts]

        if any(lbl in NEGATION_SIGNS for lbl in labels):
            return "HEAD_SHAKE", "🙅 Negation (Head Shake & Furrowed Brow)"
        elif any(lbl == "ANGRY" for lbl in labels):
            return "ANGRY_EXPRESSION", "😠 Intense Brow (Angry Emotion)"
        elif any(lbl in ["HAPPY", "EXCITED"] for lbl in labels):
            return "HAPPY_EXPRESSION", "😄 Excited/Happy (Warm Smile)"
        elif any(lbl == "AFRAID" for lbl in labels):
            return "AFRAID_EXPRESSION", "😨 Afraid/Fear (Wide Eyes)"
        elif intent == "YES_NO_QUESTION":
            return "EYEBROWS_RAISED", "🤨 Yes/No Question (Eyebrows Raised & Head Forward)"
        elif intent == "WH_QUESTION" or any(lbl in WH_SIGNS for lbl in labels):
            return "EYEBROWS_FURROWED", "🧐 WH-Question (Eyebrows Furrowed & Head Tilt)"
        elif intent == "REQUEST":
            return "FOCUSED_INTENT", "🙏 Request / Need (Intent Gaze)"
        elif intent == "SOCIAL_GREETING":
            return "FRIENDLY_SMILE", "😊 Social Greeting (Warm Smile)"
        return "NEUTRAL", "🙂 Neutral Statement"

    def _segment_clauses(self, concepts: List[ConceptItem]) -> List[List[ConceptItem]]:
        """
        Segments sentences into independent Action Proposition Chunks (APCs).
        Handles chronological subordination (e.g. 'BEFORE', 'AFTER', 'BECAUSE', 'THEN').
        """
        raw_clauses: List[Tuple[str, List[ConceptItem]]] = []
        current_clause: List[ConceptItem] = []
        current_conj = "MAIN"

        for item in concepts:
            lbl = item.concept_id.upper()
            if lbl in CLAUSE_BOUNDARY_SIGNS:
                if current_clause:
                    raw_clauses.append((current_conj, current_clause))
                    current_clause = []
                current_conj = lbl
            else:
                current_clause.append(item)

        if current_clause:
            raw_clauses.append((current_conj, current_clause))

        if not raw_clauses:
            return [concepts]

        # 1. Check Cause-Before-Effect (e.g. 'BECAUSE', 'IF')
        has_cause = any(conj in CAUSE_CONDITION_CONJUNCTIONS for conj, _ in raw_clauses)
        if has_cause:
            cause_clauses = [c for conj, c in raw_clauses if conj in CAUSE_CONDITION_CONJUNCTIONS]
            main_clauses = [c for conj, c in raw_clauses if conj not in CAUSE_CONDITION_CONJUNCTIONS]
            return cause_clauses + main_clauses

        # 2. Sequential Chronological Pipeline for 'BEFORE' / 'AFTER' / 'THEN' / 'AND'
        final_clauses: List[List[ConceptItem]] = []
        for conj, clause in raw_clauses:
            if conj == "BEFORE" or conj == "THEN":
                # In ISL: Action A [BEFORE Action B] -> Action A -> [THEN] Action B
                clause_with_then = [ConceptItem(concept_id="THEN")] + clause
                final_clauses.append(clause_with_then)
            else:
                final_clauses.append(clause)

        return final_clauses if final_clauses else [concepts]

    def _reorder_single_clause(self, concepts: List[ConceptItem]) -> List[ConceptItem]:
        time_items = []
        place_items = []
        subject_items = []
        object_items = []
        modifier_items = []
        verb_items = []
        wh_items = []
        neg_items = []
        letters_and_digits = []
        other_items = []

        for item in concepts:
            lbl = item.concept_id.upper()
            if lbl.startswith("LETTER_") or lbl.startswith("DIGIT_"):
                letters_and_digits.append(item)
            elif lbl in TIME_SIGNS:
                time_items.append(item)
            elif lbl in WH_SIGNS:
                wh_items.append(item)
            elif lbl in NEGATION_SIGNS:
                neg_items.append(item)
            elif lbl in PLACE_SIGNS:
                place_items.append(item)
            elif lbl in SUBJECT_SIGNS:
                subject_items.append(item)
            elif lbl in OBJECT_SIGNS:
                object_items.append(item)
            elif lbl in VERB_SIGNS:
                verb_items.append(item)
            elif lbl in MODIFIER_SIGNS:
                modifier_items.append(item)
            else:
                other_items.append(item)

        # Standard ISL Clause Syntax:
        # [Time] -> [Subject / Topic] -> [Place / Setting] -> [Object] -> [Letters / Digits / Modifiers] -> [Other] -> [Verb] -> [Negation] -> [WH-Question]
        final_sequence = []
        final_sequence.extend(time_items)
        final_sequence.extend(subject_items)
        final_sequence.extend(modifier_items)
        final_sequence.extend(other_items)
        final_sequence.extend(letters_and_digits)
        final_sequence.extend(place_items)
        final_sequence.extend(object_items)
        final_sequence.extend(verb_items)
        final_sequence.extend(neg_items)
        final_sequence.extend(wh_items)

        # Deduplicate while preserving repetition for letters/digits/then
        deduped = []
        seen_labels = set()
        for item in final_sequence:
            lbl = item.concept_id.upper()
            if lbl.startswith("LETTER_") or lbl.startswith("DIGIT_") or lbl in ["UNKNOWN", "THEN"]:
                deduped.append(item)
            elif lbl not in seen_labels:
                seen_labels.add(lbl)
                deduped.append(item)

        return deduped

isl_realization_engine = ISLRealizationEngine()
