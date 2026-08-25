import 'dart:convert';

/// Data model representing an individual sign item in the playback queue.
class SignSequenceItem {
  final int position;
  final String signId;
  final String label;
  final String englishConcept;
  final String? originalWord;
  final String clipAsset;
  final bool isUnknown;
  final String nmsMarker;
  final String facialExpression;

  SignSequenceItem({
    required this.position,
    required this.signId,
    required this.label,
    required this.englishConcept,
    this.originalWord,
    required this.clipAsset,
    this.isUnknown = false,
    required this.nmsMarker,
    required this.facialExpression,
  });

  Map<String, dynamic> toJson() => {
    'position': position,
    'sign_id': signId,
    'label': label,
    'english_concept': englishConcept,
    'original_word': originalWord,
    'clip_asset': clipAsset,
    'is_unknown': isUnknown,
    'nms_marker': nmsMarker,
    'facial_expression': facialExpression,
  };
}

/// Data model representing the complete translation response.
class ISLSequenceResponse {
  final String status;
  final String transcript;
  final String intent;
  final List<SignSequenceItem> sequence;
  final int totalSigns;
  final double durationEstimateSec;
  final bool hasUnknowns;
  final String nmsMarker;
  final String facialExpression;
  final String? reason;

  ISLSequenceResponse({
    required this.status,
    required this.transcript,
    required this.intent,
    required this.sequence,
    required this.totalSigns,
    required this.durationEstimateSec,
    required this.hasUnknowns,
    required this.nmsMarker,
    required this.facialExpression,
    this.reason,
  });
}

/// Concept helper for grammar chunking.
class ConceptItem {
  final String conceptId;
  final String? originalWord;

  ConceptItem({required this.conceptId, this.originalWord});
}

/// 100% Offline Pure Dart ISL Grammar & Translation Engine.
class ISLEngine {
  static final Set<String> _stopWords = {
    "the", "a", "an", "is", "are", "am", "was", "were", "be", "been", "being",
    "to", "of", "in", "at", "on", "for", "about", "into", "through",
    "during", "above", "below", "from", "up", "down",
    "out", "off", "over", "under", "again", "further", "once",
    "will", "shall", "would", "should", "it", "its", "do", "does", "did", "any"
  };

  static final Map<String, String> _conjunctions = {
    "and": "AND", "but": "BUT", "then": "THEN", "because": "BECAUSE",
    "so": "SO", "or": "OR", "while": "WHILE", "also": "ALSO",
    "before": "BEFORE", "after": "AFTER"
  };

  static final Set<String> _timeSigns = {
    "TODAY", "TOMORROW", "YESTERDAY", "NOW", "MORNING_TIME", "AFTERNOON", "NIGHT",
    "LATER", "BEFORE", "AFTER", "DAY", "WEEK", "MONTH",
    "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY",
    "ALWAYS", "NEVER", "SOMETIMES", "EARLY", "LATE", "SOON", "EVERYDAY", "EVERY", "MORNING", "THEN"
  };

  static final Set<String> _whSigns = {
    "WHAT", "WHERE", "WHEN", "WHY", "HOW", "WHO", "WHICH", "HOW_MUCH", "HOW_MANY"
  };

  static final Set<String> _negationSigns = {"NO", "CANNOT"};

  static final Set<String> _verbSigns = {
    "WANT", "NEED", "LIKE", "KNOW", "UNDERSTAND", "GO", "COME", "STOP",
    "WAIT", "EAT", "DRINK", "SLEEP", "WAKE", "WORK", "STUDY", "READ",
    "WRITE", "SEE", "HEAR", "SPEAK", "HELP", "GIVE", "TAKE", "MAKE",
    "DO", "HAVE", "LIVE", "MEET", "CALL", "OPEN", "CLOSE", "START", "FINISH",
    "LEARN", "TEACH", "WATCH", "LISTEN", "BUY", "PAY", "SEND", "LOVE",
    "REMEMBER", "FORGET", "SIT", "STAND", "RUN", "WALK", "PLAY", "COOK",
    "CLEAN", "DRIVE", "TALK", "LOOK", "FEEL", "TELL"
  };

  static final Set<String> _placeSigns = {
    "SCHOOL", "COLLEGE", "HOME", "HOUSE", "OFFICE", "HOSPITAL", "SHOP", "MARKET",
    "BATHROOM", "ROOM", "ROAD", "CITY", "PLACE", "INDIA", "BANK", "AIRPORT",
    "STATION", "HOTEL", "RESTAURANT", "POLICE_STATION", "PARK", "CLASS"
  };

  static final Set<String> _objectSigns = {
    "WATER", "FOOD", "TEA", "COFFEE", "MILK", "BREAD", "RICE", "APPLE", "FRUIT",
    "MEDICINE", "BOOK", "PHONE", "MONEY", "PRICE", "TICKET", "BAG", "COMPUTER",
    "INTERNET", "WIFI", "ADDRESS", "NUMBER", "TIME", "BUS", "TRAIN", "CAR",
    "NAME", "NAME_CARD", "DOOR", "WINDOW", "KEY", "PEN", "PAPER", "SHIRT", "PANTS",
    "SHOES", "SUN", "RAIN", "PROBLEM", "IDEA", "BREAKFAST", "LUNCH", "DINNER"
  };

  static final Set<String> _subjectSigns = {
    "I", "ME", "MY", "YOU", "YOUR", "HE", "SHE", "WE", "THEY",
    "PERSON", "FRIEND", "FAMILY", "MOTHER", "FATHER", "BROTHER", "SISTER",
    "CHILD", "TEACHER", "STUDENT", "DOCTOR", "POLICE", "BOY", "GIRL", "MAN", "WOMAN"
  };

  static final Set<String> _modifierSigns = {
    "BIG", "SMALL", "HOT", "COLD", "HAPPY", "SAD", "TIRED", "SICK",
    "FAST", "SLOW", "EASY", "DIFFICULT", "BUSY", "READY", "IMPORTANT", "NEW",
    "GOOD", "BAD", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
    "MORE", "LESS", "SAME", "DIFFERENT", "VERY", "ANGRY", "AFRAID", "EXCITED",
    "BORED", "PAIN", "HUNGRY", "THIRSTY", "QUICKLY", "TOGETHER", "ALONE", "ALL",
    "SOME", "MANY", "LITTLE", "WITH"
  };

  static final Set<String> _clauseBoundaries = {
    "AND", "BUT", "THEN", "BECAUSE", "SO", "OR", "WHILE", "ALSO", "IF", "BEFORE", "AFTER"
  };

  static final Map<String, String> _lemmas = {
    "helps": "help", "helped": "help", "helping": "help",
    "wants": "want", "wanted": "want", "wanting": "want",
    "needs": "need", "needed": "need", "needing": "need",
    "likes": "like", "liked": "like", "liking": "like",
    "knows": "know", "knew": "know", "known": "know",
    "understands": "understand", "understood": "understand",
    "goes": "go", "going": "go", "went": "go", "gone": "go",
    "comes": "come", "coming": "come", "came": "come",
    "stops": "stop", "stopped": "stop", "stopping": "stop",
    "waits": "wait", "waited": "wait", "waiting": "wait",
    "eats": "eat", "ate": "eat", "eaten": "eat", "eating": "eat",
    "drinks": "drink", "drank": "drink", "drunk": "drink", "drinking": "drink",
    "sleeps": "sleep", "slept": "sleep", "sleeping": "sleep",
    "wakes": "wake", "woke": "wake", "waking": "wake",
    "works": "work", "worked": "work", "working": "work",
    "studies": "study", "studied": "study", "studying": "study",
    "reads": "read", "reading": "read",
    "writes": "write", "wrote": "write", "written": "write", "writing": "write",
    "sees": "see", "saw": "see", "seen": "see", "seeing": "see",
    "hears": "hear", "heard": "hear", "hearing": "hear",
    "speaks": "speak", "spoke": "speak", "spoken": "speak",
    "gives": "give", "gave": "give", "given": "give",
    "takes": "take", "took": "take", "taken": "take",
    "makes": "make", "made": "make", "making": "make",
    "does": "do", "did": "do", "done": "do", "doing": "do",
    "has": "have", "had": "have", "having": "have",
    "lives": "live", "lived": "live", "living": "live",
    "meets": "meet", "met": "meet", "meeting": "meet",
    "calls": "call", "called": "call", "calling": "call",
    "feels": "feel", "felt": "feel", "feeling": "feel",
    "tells": "tell", "told": "tell", "telling": "tell",
    "friends": "friend", "books": "book", "days": "day", "weeks": "week",
    "students": "student", "teachers": "teacher", "doctors": "doctor", "schools": "school"
  };

  static final Map<String, String> _synonyms = {
    "hi": "HELLO", "hey": "HELLO", "namaste": "HELLO",
    "fine": "GOOD", "nice": "GOOD", "great": "GOOD", "superb": "GOOD",
    "thanks": "THANK_YOU", "thank": "THANK_YOU",
    "kindly": "PLEASE", "request": "PLEASE",
    "apologies": "SORRY", "pardon": "SORRY",
    "ok": "OKAY", "alright": "OKAY",
    "myself": "I", "i'm": "I", "i am": "I",
    "mine": "MY", "yours": "YOUR", "he's": "HE", "she's": "SHE",
    "currently": "NOW", "right now": "NOW",
    "soon": "SOON", "afterwards": "LATER",
    "desire": "WANT", "require": "NEED", "enjoy": "LIKE",
    "travel": "GO", "arrive": "COME", "pause": "STOP",
    "consume": "EAT", "dine": "EAT", "slumber": "SLEEP",
    "awake": "WAKE", "job": "WORK", "duty": "WORK",
    "assist": "HELP", "support": "HELP",
    "mobile": "PHONE", "cellphone": "PHONE",
    "cash": "MONEY", "rupees": "MONEY",
    "pal": "FRIEND", "buddy": "FRIEND",
    "mom": "MOTHER", "mummy": "MOTHER", "maa": "MOTHER",
    "dad": "FATHER", "papa": "FATHER", "bro": "BROTHER", "sis": "SISTER",
    "mad": "ANGRY", "furious": "ANGRY",
    "scared": "AFRAID", "fear": "AFRAID",
    "thrilled": "EXCITED", "eager": "EXCITED",
    "fast": "QUICKLY", "rapidly": "QUICKLY",
    "fever": "SICK", "cricket": "PLAY", "homework": "STUDY"
  };

  /// Translate English Transcript into an ordered ISL Sign Sequence.
  static ISLSequenceResponse translate(String transcript, {String fallbackMode = "fingerspell"}) {
    final cleanText = transcript.trim();
    if (cleanText.isEmpty) {
      return ISLSequenceResponse(
        status: "unsupported",
        transcript: "",
        intent: "STATEMENT",
        sequence: [],
        totalSigns: 0,
        durationEstimateSec: 0,
        hasUnknowns: false,
        nmsMarker: "NEUTRAL",
        facialExpression: "🙂 Neutral Statement",
        reason: "Empty input text.",
      );
    }

    // 1. Semantic Token Extraction & Lemmatization
    final concepts = _extractConcepts(cleanText);
    if (concepts.isEmpty) {
      return ISLSequenceResponse(
        status: "unsupported",
        transcript: cleanText,
        intent: "STATEMENT",
        sequence: [],
        totalSigns: 0,
        durationEstimateSec: 0,
        hasUnknowns: false,
        nmsMarker: "NEUTRAL",
        facialExpression: "🙂 Neutral Statement",
        reason: "No meaningful concepts could be extracted.",
      );
    }

    // 2. Intent & NMS Detection
    final intent = _detectIntent(cleanText, concepts);
    final nmsPair = _getNMS(intent, concepts);

    // 3. Multi-Clause Sequential Chunks (SAPE)
    final clauses = _segmentClauses(concepts);
    final List<ConceptItem> reorderedConcepts = [];
    for (final clause in clauses) {
      reorderedConcepts.addAll(_reorderClause(clause));
    }

    // 4. Resolve Signs & Auto-Fingerspell
    final List<SignSequenceItem> sequence = [];
    int pos = 0;
    bool hasUnknowns = false;

    for (final c in reorderedConcepts) {
      final lbl = c.conceptId.toUpperCase();
      
      if (lbl.startsWith("LETTER_")) {
        final char = lbl.split("_")[1];
        sequence.add(SignSequenceItem(
          position: pos++,
          signId: lbl,
          label: lbl,
          englishConcept: "letter ${char.toLowerCase()}",
          originalWord: c.originalWord,
          clipAsset: "assets/clips/$lbl.mp4",
          nmsMarker: "FINGERSPELLING",
          facialExpression: "🔤 Manual Alphabet (Fingerspelling)",
        ));
      } else if (lbl.startsWith("DIGIT_")) {
        final digit = lbl.split("_")[1];
        sequence.add(SignSequenceItem(
          position: pos++,
          signId: lbl,
          label: lbl,
          englishConcept: "digit $digit",
          originalWord: c.originalWord,
          clipAsset: "assets/clips/$lbl.mp4",
          nmsMarker: "DIGIT",
          facialExpression: "🔢 Number Sign (Digit)",
        ));
      } else {
        final knownSign = _lookupSign(lbl);
        if (knownSign != null) {
          sequence.add(SignSequenceItem(
            position: pos++,
            signId: knownSign,
            label: lbl,
            englishConcept: lbl.toLowerCase().replaceAll("_", " "),
            originalWord: c.originalWord,
            clipAsset: "assets/clips/${knownSign}_v1.mp4",
            nmsMarker: nmsPair['marker']!,
            facialExpression: nmsPair['expression']!,
          ));
        } else {
          // Unrecorded word -> Auto Fingerspell
          final orig = c.originalWord ?? lbl;
          if (fallbackMode == "fingerspell" && orig.isNotEmpty) {
            hasUnknowns = true;
            for (int i = 0; i < orig.length; i++) {
              final ch = orig[i].toUpperCase();
              if (RegExp(r'[A-Z]').hasMatch(ch)) {
                sequence.add(SignSequenceItem(
                  position: pos++,
                  signId: "LETTER_$ch",
                  label: "LETTER_$ch",
                  englishConcept: "letter ${ch.toLowerCase()}",
                  originalWord: orig,
                  clipAsset: "assets/clips/LETTER_$ch.mp4",
                  nmsMarker: "FINGERSPELLING",
                  facialExpression: "🔤 Manual Alphabet (Fingerspelling)",
                ));
              } else if (RegExp(r'[0-9]').hasMatch(ch)) {
                sequence.add(SignSequenceItem(
                  position: pos++,
                  signId: "DIGIT_$ch",
                  label: "DIGIT_$ch",
                  englishConcept: "digit $ch",
                  originalWord: orig,
                  clipAsset: "assets/clips/DIGIT_$ch.mp4",
                  nmsMarker: "DIGIT",
                  facialExpression: "🔢 Number Sign (Digit)",
                ));
              }
            }
          } else {
            hasUnknowns = true;
            sequence.add(SignSequenceItem(
              position: pos++,
              signId: "SIGN_UNKNOWN",
              label: "UNKNOWN",
              englishConcept: lbl.toLowerCase(),
              originalWord: orig,
              clipAsset: "assets/clips/unknown.mp4",
              isUnknown: true,
              nmsMarker: "UNKNOWN",
              facialExpression: "❓ Unknown Concept Fallback",
            ));
          }
        }
      }
    }

    return ISLSequenceResponse(
      status: "supported",
      transcript: cleanText,
      intent: intent,
      sequence: sequence,
      totalSigns: sequence.length,
      durationEstimateSec: (sequence.length * 1.4),
      hasUnknowns: hasUnknowns,
      nmsMarker: nmsPair['marker']!,
      facialExpression: nmsPair['expression']!,
    );
  }

  static List<ConceptItem> _extractConcepts(String text) {
    final clean = text.toLowerCase().replaceAll(RegExp(r'[^\w\s]'), ' ');
    final tokens = clean.split(RegExp(r'\s+')).where((t) => t.isNotEmpty).toList();
    final List<ConceptItem> concepts = [];
    int i = 0;

    final multiPhrases = [
      ["thank", "you", "THANK_YOU"],
      ["good", "morning", "GOOD", "MORNING"],
      ["good", "afternoon", "GOOD", "AFTERNOON"],
      ["good", "night", "GOOD", "NIGHT"],
      ["wake", "up", "WAKE"],
      ["every", "morning", "EVERY", "MORNING"],
      ["every", "day", "EVERYDAY"],
      ["eat", "breakfast", "BREAKFAST", "EAT"],
      ["eat", "lunch", "LUNCH", "EAT"],
      ["eat", "dinner", "DINNER", "EAT"],
      ["with", "my", "friends", "MY", "FRIEND", "WITH"],
      ["with", "friends", "FRIEND", "WITH"]
    ];

    while (i < tokens.length) {
      bool matched = false;

      for (final p in multiPhrases) {
        final pLen = p.length - 1;
        if (i + pLen <= tokens.length) {
          final sub = tokens.sublist(i, i + pLen);
          if (sub.join(" ") == p.sublist(0, pLen).join(" ")) {
            for (int k = pLen; k < p.length; k++) {
              concepts.add(ConceptItem(conceptId: p[k]));
            }
            i += pLen;
            matched = true;
            break;
          }
        }
      }

      if (matched) continue;

      final token = tokens[i];

      if (RegExp(r'^\d+$').hasMatch(token)) {
        for (int d = 0; d < token.length; d++) {
          concepts.add(ConceptItem(conceptId: "DIGIT_${token[d]}", originalWord: token));
        }
        i++;
        continue;
      }

      if (_conjunctions.containsKey(token)) {
        concepts.add(ConceptItem(conceptId: _conjunctions[token]!));
        i++;
        continue;
      }

      if (_stopWords.contains(token)) {
        i++;
        continue;
      }

      final norm = _lemmas[token] ?? token;
      final syn = _synonyms[norm] ?? _synonyms[token];
      final finalLabel = syn ?? norm.toUpperCase();

      concepts.add(ConceptItem(conceptId: finalLabel, originalWord: token));
      i++;
    }

    return concepts;
  }

  static String _detectIntent(String text, List<ConceptItem> concepts) {
    final labels = concepts.map((c) => c.conceptId).toSet();
    if (labels.any((l) => _whSigns.contains(l))) return "WH_QUESTION";
    if (text.trim().endsWith("?") || RegExp(r'^(do|does|did|can|is|are|will|would|could)\b', caseSensitive: false).hasMatch(text)) {
      return "YES_NO_QUESTION";
    }
    if (labels.any((l) => ["PLEASE", "HELP", "WANT", "NEED"].contains(l))) return "REQUEST";
    if (labels.any((l) => ["HELLO", "THANK_YOU", "WELCOME", "SORRY", "GOOD"].contains(l))) return "SOCIAL_GREETING";
    if (labels.any((l) => _negationSigns.contains(l))) return "NEGATION";
    return "STATEMENT";
  }

  static Map<String, String> _getNMS(String intent, List<ConceptItem> concepts) {
    final labels = concepts.map((c) => c.conceptId).toSet();
    if (labels.any((l) => _negationSigns.contains(l))) {
      return {'marker': 'HEAD_SHAKE', 'expression': '🙅 Negation (Head Shake & Furrowed Brow)'};
    }
    if (intent == "YES_NO_QUESTION") {
      return {'marker': 'EYEBROWS_RAISED', 'expression': '🤨 Yes/No Question (Eyebrows Raised)'};
    }
    if (intent == "WH_QUESTION" || labels.any((l) => _whSigns.contains(l))) {
      return {'marker': 'EYEBROWS_FURROWED', 'expression': '🧐 WH-Question (Eyebrows Furrowed)'};
    }
    if (intent == "REQUEST") {
      return {'marker': 'FOCUSED_INTENT', 'expression': '🙏 Request (Focused Gaze)'};
    }
    if (intent == "SOCIAL_GREETING") {
      return {'marker': 'FRIENDLY_SMILE', 'expression': '😊 Social Greeting (Warm Smile)'};
    }
    return {'marker': 'NEUTRAL', 'expression': '🙂 Neutral Statement'};
  }

  static List<List<ConceptItem>> _segmentClauses(List<ConceptItem> concepts) {
    final List<Map<String, dynamic>> rawClauses = [];
    List<ConceptItem> current = [];
    String currentConj = "MAIN";

    for (final item in concepts) {
      if (_clauseBoundaries.contains(item.conceptId)) {
        if (current.isNotEmpty) {
          rawClauses.add({'conj': currentConj, 'clause': current});
          current = [];
        }
        currentConj = item.conceptId;
      } else {
        current.add(item);
      }
    }
    if (current.isNotEmpty) {
      rawClauses.add({'conj': currentConj, 'clause': current});
    }

    final List<List<ConceptItem>> finalClauses = [];
    for (final rc in rawClauses) {
      final conj = rc['conj'] as String;
      final clause = rc['clause'] as List<ConceptItem>;
      if (conj == "BEFORE" || conj == "THEN") {
        finalClauses.add([ConceptItem(conceptId: "THEN"), ...clause]);
      } else {
        finalClauses.add(clause);
      }
    }
    return finalClauses.isNotEmpty ? finalClauses : [concepts];
  }

  static List<ConceptItem> _reorderClause(List<ConceptItem> concepts) {
    final List<ConceptItem> timeItems = [];
    final List<ConceptItem> placeItems = [];
    final List<ConceptItem> subjectItems = [];
    final List<ConceptItem> objectItems = [];
    final List<ConceptItem> modifierItems = [];
    final List<ConceptItem> verbItems = [];
    final List<ConceptItem> whItems = [];
    final List<ConceptItem> negItems = [];
    final List<ConceptItem> lettersAndDigits = [];
    final List<ConceptItem> otherItems = [];

    for (final item in concepts) {
      final lbl = item.conceptId;
      if (lbl.startsWith("LETTER_") || lbl.startsWith("DIGIT_")) {
        lettersAndDigits.add(item);
      } else if (_timeSigns.contains(lbl)) {
        timeItems.add(item);
      } else if (_whSigns.contains(lbl)) {
        whItems.add(item);
      } else if (_negationSigns.contains(lbl)) {
        negItems.add(item);
      } else if (_placeSigns.contains(lbl)) {
        placeItems.add(item);
      } else if (_subjectSigns.contains(lbl)) {
        subjectItems.add(item);
      } else if (_objectSigns.contains(lbl)) {
        objectItems.add(item);
      } else if (_verbSigns.contains(lbl)) {
        verbItems.add(item);
      } else if (_modifierSigns.contains(lbl)) {
        modifierItems.add(item);
      } else {
        otherItems.add(item);
      }
    }

    final List<ConceptItem> result = [
      ...timeItems,
      ...subjectItems,
      ...modifierItems,
      ...otherItems,
      ...lettersAndDigits,
      ...placeItems,
      ...objectItems,
      ...verbItems,
      ...negItems,
      ...whItems
    ];

    final List<ConceptItem> deduped = [];
    final Set<String> seen = {};
    for (final item in result) {
      final lbl = item.conceptId;
      if (lbl.startsWith("LETTER_") || lbl.startsWith("DIGIT_") || lbl == "THEN") {
        deduped.add(item);
      } else if (!seen.contains(lbl)) {
        seen.add(lbl);
        deduped.add(item);
      }
    }
    return deduped;
  }

  static String? _lookupSign(String label) {
    if (_timeSigns.contains(label) || _verbSigns.contains(label) || _placeSigns.contains(label) ||
        _objectSigns.contains(label) || _subjectSigns.contains(label) || _modifierSigns.contains(label) ||
        _whSigns.contains(label) || _negationSigns.contains(label)) {
      return label;
    }
    return null;
  }
}
