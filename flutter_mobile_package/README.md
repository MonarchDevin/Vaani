# Flutter Mobile Offline Package (ISL Voice Studio)

This package contains everything needed to run **100% Offline English Voice to Indian Sign Language** inside your Flutter mobile application (`vani_project`).

---

## 📦 What's Inside

1. **`lib/isl_engine.dart`**: Complete, self-contained native Dart ISL Grammar, SOV reordering, SAPE multi-clause chunker, and auto-fingerspelling resolver (<1ms latency).
2. **`assets/lexicon_data.json`**: Structured metadata for all 290 signs (labels, synonyms, categories).
3. **`assets/clips/*.mp4`**: All 290 mobile-ready `.mp4` video clips.

---

## 🚀 Quick Integration in Your Flutter App (`vani_project`)

### Step 1: Copy Assets & Dart Engine
1. Copy `lib/isl_engine.dart` into your Flutter app's `lib/` folder.
2. Copy `assets/lexicon_data.json` and `assets/clips/` into your Flutter app's `assets/` folder.

### Step 2: Update `pubspec.yaml`
Add the assets and recommended audio/video packages:

```yaml
dependencies:
  flutter:
    sdk: flutter
  speech_to_text: ^6.6.0        # Native Offline ASR (Google/Apple)
  video_player: ^2.8.2          # Video player
  cached_video_player_plus: ^2.0.0

flutter:
  assets:
    - assets/lexicon_data.json
    - assets/clips/
```

---

## 💡 How to Use in Dart (Zero-Server Offline Translation)

```dart
import 'package:your_app/isl_engine.dart';

// When voice is recorded via speech_to_text:
String spokenText = "I wake up early every morning and eat breakfast before I go to school with my friends";

// 1. Translate directly on-device in <1 millisecond:
ISLSequenceResponse response = ISLEngine.translate(spokenText);

print("Intent: ${response.intent}");
print("Facial Expression: ${response.facialExpression}");
print("Total Signs: ${response.totalSigns}");

// 2. Play the sign clips in your Video Player:
for (var sign in response.sequence) {
  print("Playing: ${sign.label} -> ${sign.clipAsset}");
}
```

---

## ✨ Features Supported

- ✅ **Full ISL Grammar Reordering:** `[Time] -> [Subject] -> [Place] -> [Object] -> [Modifiers] -> [Verb] -> [Negation] -> [WH_Question]`
- ✅ **Sequential Action Proposition Engine (SAPE):** Handles long complex narrative routines without scrambled verbs.
- ✅ **Automatic Fingerspelling (A-Z):** Any unrecorded word (e.g. personal names, numbers, OTPs) is automatically fingerspelled.
- ✅ **Non-Manual Signals (NMS):** Returns facial expression guides (eyebrows raised/furrowed, head shakes) for accessibility.
- ✅ **100% Offline:** 0ms network latency, 0 server cost.
