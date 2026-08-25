# Project File Structure

```text
isl-to-voice/
├── README.md
├── architecture.md
├── features.md
├── phases.md
├── project-rules.md
├── data-schema.md
├── recognition.md
├── recording-tool.md
├── testing.md
├── limitations.md
├── security.md
├── decisions.md
├── glossary.md
│
├── src/
│   ├── index.html
│   ├── css/
│   │   └── app.css
│   ├── js/
│   │   ├── app.js
│   │   ├── camera.js
│   │   ├── landmarks.js
│   │   ├── features.js
│   │   ├── segmentation.js
│   │   ├── dtw.js
│   │   ├── matcher.js
│   │   ├── sentence.js
│   │   ├── tts.js
│   │   └── diagnostics.js
│   └── assets/
│
├── data/
│   └── signs/
│
├── tests/
│   ├── unit/
│   └── integration/
│
└── scripts/
    └── validate-dataset.js
```

The exact framework/library structure can change, but module responsibilities should remain separated.
