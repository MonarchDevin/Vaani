# ISL to Voice — Indian Sign Language to Speech Translation

A high-performance, browser-based **Indian Sign Language (ISL) recognition and speech synthesis system**. 

The system captures real-time video or webcam landmarks, computes invariant geometric features, segments kinetic motion trajectories, and matches them against multi-signer reference templates using **Dynamic Time Warping (DTW)** with calibrated rejection thresholds and **Neural Text-to-Speech (TTS)** output.

---

## 🌟 Key Features

- **📹 Live Camera Recognition**: Real-time sign language recognition with glowing skeletal overlays for hands, arms, and upper-body pose.
- **📁 Video File Upload**: Upload recorded MP4/WebM videos with playback controls (0.25x - 2.0x speeds) and timeline scrubbers.
- **🎙️ Reference Recording Studio**: Record custom sign language gesture repetitions directly from your browser. Includes 3-2-1 countdown, real-time skeleton tracking, quality checks, animated loop replay, and dynamic model registration.
- **🗣️ Neural Text-to-Speech (TTS)**: Synthesizes translated sentences into natural Indian English and Hindi neural voices via `edge-tts` with low-latency audio caching.
- **📊 Signer-Independent Benchmark & LOSO-CV**: Built-in evaluation dashboard supporting Leave-One-Signer-Out Cross-Validation (LOSO-CV), Macro F1, False Acceptance Rate (FAR), and `UNKNOWN` rejection metrics.
- **📖 ISL Vocabulary Catalog**: Interactive dictionary of vocabulary concepts with one-click virtual test simulation.

---

## 🏗️ Architecture & Pipeline

```text
Camera / Video Upload
       │
       ▼
MediaPipe Hands & Pose (Client-side JS)
       │ (Normalized landmark streams via WebSocket)
       ▼
Geometric Feature Normalizer (Scale & Translation Invariant)
       │
       ▼
Temporal Motion Segmenter (Kinetic Energy Windowing)
       │
       ▼
Multi-Signer DTW Pattern Matcher (Calibrated Rejection Thresholds)
       │
       ▼
Sentence Token Buffer (Grammar & De-duplication)
       │
       ▼
Neural TTS Engine (Indian English & Hindi Neural Voices)
```

---

## 🚀 Getting Started

### Prerequisites
- **Python 3.9+** (Tested on Python 3.10, 3.11, 3.12, 3.14)
- **Modern Web Browser** (Chrome, Edge, Firefox, Brave) with camera access enabled.

### 1. Installation

Clone the repository and install the required Python dependencies:

```bash
# Clone repository
git clone https://github.com/your-username/video-to-text.git
cd video-to-text

# Install dependencies
pip install -r requirements.txt
```

### 2. Run the Application

Start the FastAPI backend server:

```bash
python backend/main.py
```

The application will start on:
👉 **[http://localhost:8000](http://localhost:8000)** (or `http://127.0.0.1:8000`)

Open the URL in your web browser to start using the system.

---

## 📖 How to Use

### 1. Live Recognition
1. Navigate to the **"📹 Live Recognizer"** tab.
2. Click **"Start Camera"** and grant webcam permissions.
3. Position yourself centered with your upper torso and hands visible.
4. Perform an ISL sign (e.g. *Hello*, *Thank You*, *Water*, *Help*).
5. The system displays the recognized sign, match confidence percentage, token buffer, and automatically speaks the phrase aloud.

### 2. Video Upload Recognition
1. Click **"📁 Upload Video"** under Input Mode on the Live Recognizer tab.
2. Click **"Choose Video File"** and select a gesture video (MP4, WebM, QuickTime).
3. Click **"Play & Recognize"** to process the video with skeleton overlays and real-time recognition.

### 3. Virtual Sign Test
- Use the **"🧪 Virtual Sign Test"** dropdown to simulate landmark trajectories for any sign or synthetic noise gesture.

---

## 🎙️ Training / Adding Your Own Words

You do **not** need complex GPU deep learning training. The system uses a **Normalized Landmark DTW Template Engine**. Training a new word is as simple as recording reference gesture repetitions!

### Step-by-Step Guide:

1. Open **[http://localhost:8000](http://localhost:8000)** and switch to the **"🎙️ Recording Studio"** tab.
2. Fill in the sign details:
   - **Sign ID / Concept**: e.g., `NAMASTE`, `WELCOME`, `COFFEE` (in uppercase).
   - **Display Label**: e.g., `Namaste`, `Welcome`.
   - **Spoken Speech Phrase**: e.g., `Namaste, welcome to our home!`.
   - **Signer ID**: e.g., `signer_001` (anonymous identifier).
3. Click **"● Start Countdown & Record"** (auto-starts the camera if not already active).
4. Perform the gesture naturally during the 3-2-1 countdown and the ~2.8s recording window.
5. Review the animated skeleton playback on the replay canvas.
6. Verify the badge shows **"Good quality recording"** and click **"💾 Save Example to Model"**.
7. **Best Practice**: Record **4 to 6 repetitions** per sign with natural variations in speed and position across 2+ signers.

> Newly saved signs are **instantly registered in memory** and ready for real-time recognition without restarting the server!

---

## 🧪 Running Tests & Evaluation

### Run Unit Tests
To run the automated test suite verifying feature normalization, DTW distance computation, sentence buffering, and cross-validation:

```bash
python -m unittest discover tests
```

### Run Signer-Independent Benchmark
To run the holdout benchmark evaluating isolated accuracy, Macro F1, and `UNKNOWN` rejection against unseen signers:

```bash
python scripts/evaluate.py
```

Or run it interactively via the **"📊 Benchmark & Eval"** tab in the web interface.

---

## 📂 Project Structure

```text
video-to-text/
├── backend/                  # FastAPI backend & recognition pipeline
│   ├── main.py               # Server entrypoint & WebSocket telemetry hub
│   ├── features.py           # Geometric landmark normalizer
│   ├── dtw_engine.py         # Dynamic Time Warping distance engine
│   ├── matcher.py            # Multi-signer template matcher & classifier
│   ├── segmentation.py       # Kinetic energy temporal motion segmenter
│   ├── sentence.py           # Sentence token buffer & grammar formatter
│   └── tts.py                # Neural Text-to-Speech engine (edge-tts)
├── data/                     # Reference dataset & pattern registry
│   ├── registry.json         # Master index of registered signs & metadata
│   └── signs/                # Sign folders with metadata and JSON trajectories
├── isl-model-artifacts/      # Engineering specifications & documentation
│   ├── architecture.md       # Pipeline architecture & design decisions
│   ├── data-schema.md        # Reference dataset JSON schema
│   ├── features.md           # Geometric normalization invariants
│   └── recognition.md        # Matching & rejection thresholds
├── scripts/                  # Evaluation & data generation scripts
│   ├── evaluate.py           # LOSO-CV & holdout benchmark evaluator
│   └── generate_reference_data.py # Reference dataset generator
├── src/                      # Frontend web application
│   ├── index.html            # Main UI (Recognizer, Studio, Benchmark, Vocab)
│   ├── css/app.css           # Glassmorphic dark theme stylesheet
│   └── js/                   # Frontend controllers
│       ├── app.js            # Main application orchestrator
│       ├── camera.js         # Camera stream & lighting quality manager
│       ├── landmarks.js      # MediaPipe tracker & skeleton renderer
│       ├── client.js         # Backend API & WebSocket client
│       ├── audio.js          # Audio playback & TTS manager
│       └── recorder_ui.js    # Recording Studio controller
├── tests/                    # Unit & integration test suite
│   ├── test_dtw.py           # DTW algorithm verification
│   ├── test_features.py      # Landmark normalization tests
│   ├── test_matcher.py       # Rejection & matching tests
│   ├── test_sentence.py      # Sentence buffer tests
│   └── test_loso.py          # Cross-validation fold tests
├── requirements.txt          # Python package dependencies
└── README.md                 # Project documentation
```

---

## 🛡️ License

This project is open source and available under the [MIT License](file:///e:/video-to-text-main/video-to-text-main/LICENSE).