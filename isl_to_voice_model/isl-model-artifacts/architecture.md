# Architecture

## 1. System overview

```text
Webcam
  ↓
Camera quality checks
  ↓
MediaPipe / landmark extraction
  ├─ Left hand
  ├─ Right hand
  ├─ Pose
  └─ Face / non-manual features
  ↓
Feature normalization
  ↓
Motion sequence buffer
  ↓
Sign boundary / segmentation
  ↓
Reference pattern matcher
  ↓
Top candidates + calibrated confidence
  ├─ accepted sign
  └─ UNKNOWN / ambiguous
  ↓
Sign sequence buffer
  ↓
Sentence renderer
  ↓
Text
  ↓
Browser speech synthesis
  ↓
Voice
```

## 2. Components

### Camera
Use `navigator.mediaDevices.getUserMedia()`.

Responsibilities:
- request camera permission
- display preview
- detect poor framing
- maintain a target processing rate
- never upload frames by default

### Landmark extraction
Use an open-source/browser-compatible landmark solution. The initial implementation should support hands first, then pose and face.

### Normalizer
Convert camera-dependent coordinates into relative, scale-normalized features.

Examples:
- hand relative to shoulder/torso
- distance between hands
- hand-to-face distance
- relative finger joint geometry
- palm orientation
- movement direction and velocity

Do not compare raw pixel coordinates.

### Temporal buffer
Keep a rolling sequence of normalized feature vectors.

The buffer must support:
- start/end detection
- variable signing speed
- clearing after an accepted sign
- continuous signing without requiring a large neutral pause

### Pattern matcher
MVP: Dynamic Time Warping (DTW) or a similarly robust time-series distance.

Compare a captured sequence against multiple examples for each sign.

Output:
```text
candidate_sign
distance
normalized_similarity
```

The matcher must support rejection when no candidate is sufficiently close.

### Sign registry
Local JSON files contain metadata and reference feature sequences.

### Sentence renderer
Convert accepted sign/concept IDs into a speech-friendly phrase.

Do not allow this layer to invent facts not present in the recognized sign sequence.

### TTS
Use the browser Speech Synthesis API initially.

TTS is not part of the ML model.

## 3. Runtime principle

Prefer local inference. The MVP should work without a server after assets are loaded, where browser/model compatibility permits it.

## 4. Future architecture

When pattern matching reaches its practical limit:

```text
Landmarks + RGB features
        ↓
Temporal neural encoder
        ↓
continuous ISL recognition
        ↓
ISL-aware translation
        ↓
TTS
```

Do not build this future architecture before the MVP has measurable evidence that pattern matching is insufficient.
