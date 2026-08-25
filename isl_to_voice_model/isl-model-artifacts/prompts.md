# Antigravity Build Prompts

## Prompt 1 — Bootstrap

Build the project described by the repository documentation.

Requirements:
- HTML/CSS/JS only.
- No Flutter.
- No database.
- Keep all recognition logic modular.
- Start with camera preview and diagnostics.
- Do not invent a trained model or fake recognition results.
- If a component is not implemented yet, expose a clear TODO/status rather than pretending it works.

Read:
- README.md
- architecture.md
- features.md
- phases.md
- project-rules.md

## Prompt 2 — Camera + landmarks

Implement camera access and landmark extraction.

Acceptance:
- camera starts/stops cleanly
- landmark overlays can be toggled
- FPS and landmark visibility are shown
- no frames are uploaded
- failures are visible to the developer

## Prompt 3 — Feature normalizer

Implement normalized hand/pose/face feature extraction.

Requirements:
- no raw pixel-coordinate matching
- tolerate scale and position changes
- unit-test the normalizer
- document every feature

## Prompt 4 — Recording tool

Implement the reference recording UI.

Requirements:
- sign ID
- anonymous signer ID
- start/stop
- quality validation
- normalized JSON output
- multiple examples per sign

## Prompt 5 — DTW matcher

Implement DTW and reference matching.

Requirements:
- variable sequence length
- multiple references per sign
- ranked candidates
- rejection threshold
- diagnostics showing distances
- unit tests with synthetic sequences

Do not call DTW distance a probability.

## Prompt 6 — Continuous recognition

Implement motion-based candidate segmentation and duplicate suppression.

Requirements:
- no requirement for a perfect neutral pose
- tolerate variable pauses
- avoid repeated predictions
- UNKNOWN when no candidate passes threshold

## Prompt 7 — Voice

Implement sentence buffering and browser TTS.

Requirements:
- speak only stabilized accepted output
- mute/replay
- prevent duplicate speech
- never speak UNKNOWN

## Prompt 8 — Evaluation

Build an evaluation page/script that reports signer-independent metrics.

Never mix signer IDs between train/reference and test data.

## Global rule

If a requirement conflicts with the repository documentation, stop and explain the conflict before implementing it.
