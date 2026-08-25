# English Voice to Indian Sign Language (ISL) Gesture Studio

A production-ready, deterministic 11-step English Voice to Indian Sign Language conversion system with real-time live streaming voice translation, 290 vocabulary sign video assets (including A-Z Fingerspelling and 0-9 digits), NLP Lemmatization, Non-Manual Signals (NMS) facial expression markers, and a zero-flicker HTML5 Canvas Compositor.

---

## 11-Step Pipeline Architecture

1. **English Speech** $\rightarrow$ Web Audio microphone stream, live speech recognition & audio file upload
2. **ASR** $\rightarrow$ Local Faster-Whisper (quantized int8 CPU execution on Ryzen 5) + Web Speech API live stream
3. **English Transcript** $\rightarrow$ Text normalization and punctuation stripping
4. **Semantic / Concept Extraction** $\rightarrow$ Gemini 3.5 Flash + Deterministic offline NLP Lemmatization & Concept Bridging
5. **ISL-Oriented Representation** $\rightarrow$ Structured Intermediate Representation (IR) with NMS Facial Markers & Intent
6. **ISL Realization Rules** $\rightarrow$ Deterministic grammar reordering (Topic-Comment, SOV, Time-first, WH-last, Negation, Multi-clause segmentation)
7. **Validator** $\rightarrow$ Strict JSON Schema & MVP limits enforcement (`max_sequence_signs: 24`, fail-closed)
8. **Approved Sign IDs** $\rightarrow$ Verified list of `SIGN_XXXXX`, `LETTER_X`, `DIGIT_X` tokens from 290 vocabulary
9. **Clip Resolver** $\rightarrow$ Asset mapping from Lexicon & Recording Manifest
10. **Recorded Sign Clips** $\rightarrow$ Local MP4 clip repository with replacement support
11. **Video Output** $\rightarrow$ Seamless 60fps HTML5 Canvas Compositor with zero black flicker and standalone MP4 export

---

## 📁 Where to Put Your Recorded Clips

You can add your recorded `.mp4` video clips in either of two easy ways:

### Option A: Direct Folder Placement
Drop your `.mp4` video files directly into:
```
media/clips/
```
**Naming Convention**: `<SIGN_ID>_v1.mp4`
- `SIGN_00001_v1.mp4` -> HELLO
- `SIGN_00002_v1.mp4` -> GOOD
- `SIGN_00003_v1.mp4` -> MORNING
- `SIGN_00006_v1.mp4` -> THANK_YOU
- `SIGN_00020_v1.mp4` -> NAME
- `SIGN_00191_v1.mp4` -> DIGIT_0
- `SIGN_00201_v1.mp4` -> LETTER_A
- `SIGN_00227_v1.mp4` -> SIT
- `SIGN_00238_v1.mp4` -> ANGRY

### Option B: Web UI Clip Studio (Easiest)
1. Launch the web app (`python run.py`).
2. Click the **"Clip Studio & Uploads"** tab.
3. Find any sign in the 290 grid and click **"Replace .mp4"**.
4. Select your recorded file. The system will save it into `media/clips/` and immediately mark it as **Custom Recorded**!

---

## 🚀 How to Run the Application

### 1. Setup Virtual Environment & Dependencies
```bash
# Create and activate virtual environment
python -m venv venv
source venv/bin/activate   # On Linux/macOS
# .\venv\Scripts\activate  # On Windows

# Install dependencies
pip install -r requirements.txt
```

### 2. Launch the Server & UI
```bash
python run.py
```
Open your browser to: **`http://127.0.0.1:8000`**

*(If port 8000 is occupied, the launcher automatically selects the next available port, or you can specify `--port 8080`)*

### 3. Optional: Configure Gemini Cloud AI
If you want to use Google Gemini for live semantic concept extraction in addition to the deterministic offline engine:
Create a `.env` file from the provided template:
```bash
cp .env.example .env
```
And add your API key:
```env
GEMINI_API_KEY="your_api_key_here"
GEMINI_MODEL="gemini-3.5-flash"
```
*(If no API key is provided, the system seamlessly runs 100% offline with its built-in rule-based semantic extractor)*.

---

## 🧪 Running the Automated Test Suite

To verify all golden sentences, grammar realization rules, fingerspelling, digits, and validator limits:
```bash
PYTHONPATH=. pytest backend/tests/ -v
```

---

## 📂 Project Structure

```
ISL/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes.py              # REST API endpoints (/pipeline/voice, /pipeline/text, /lexicon, /export-video)
│   │   ├── core/
│   │   │   ├── asr.py                 # Faster-Whisper ASR engine (CPU int8)
│   │   │   ├── semantic_extractor.py  # Gemini 2.5 + offline NLP rule extractor
│   │   │   ├── isl_rules.py           # Deterministic ISL grammar realization engine & NMS
│   │   │   ├── validator.py           # Strict JSON Schema & MVP limits validator
│   │   │   ├── clip_resolver.py       # Deterministic sign_id to clip resolver
│   │   │   ├── lexicon.py             # 276-sign Lexicon registry & asset synchronizer
│   │   │   └── video_stitcher.py      # Server-side standalone MP4 video stitcher
│   │   ├── models/
│   │   │   └── schemas.py             # Pydantic data schemas
│   │   └── main.py                    # FastAPI application entrypoint
│   └── tests/
│       ├── test_golden_50.py          # 50 golden test sentences & concept bridging evaluation
│       └── test_validator.py          # Validator limits & fail-closed tests
├── frontend/
│   ├── css/
│   │   └── style.css                  # Modern dark glassmorphic styling
│   ├── js/
│   │   ├── app.js                     # Main UI coordinator
│   │   ├── audio_recorder.js          # Web Audio recorder & Live Web Speech streaming
│   │   └── video_player.js            # 60fps HTML5 Canvas Compositor & gloss sync
│   └── index.html                     # Responsive single-page application
├── media/
│   ├── clips/                         # 276 recorded .mp4 clips repository
│   └── exports/                       # Stitched exported standalone MP4 videos
├── scripts/
│   └── generate_starter_clips.py      # Generates starter demonstration video clips
├── voice_to_gesture_mvp_artifacts/    # Master specifications & schemas
├── run.py                             # Quickstart launcher
└── README.md
```
